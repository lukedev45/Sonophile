import { createHmac, randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  degreeAnswers,
  harmonyAnswers,
  levelById,
  makeQuestion,
  questionSeeds,
  SESSION_LENGTH,
} from "@/exercises";
import { type Attempt, computeLevelProgress, MAX_INT4 } from "@/progress";
import { formatKey } from "@/theory";
import { handleGetProgress, handlePostAttempts } from "./attempts";
import {
  createAuthInstance,
  resetAuthForTests,
  sessionCookieName,
} from "./auth";
import { getDb, resetDbForTests } from "./db";
import type { AuthEnv } from "./env";
import {
  createRateLimiter,
  resetServerRateLimitersForTests,
} from "./rate-limit";

// Integration tests for POST /api/attempts and GET /api/progress against real
// PostgreSQL 18, covering every PR 5 acceptance criterion in the Phase 4 brief.

const TEST_SECRET = "attempts-test-secret-at-least-thirty-two-characters-long";
const SITE_ORIGIN = "http://localhost:3000";
const TEST_EMAIL_DOMAIN = "attempts-int.example.test";

const AUTH_ENV: AuthEnv = {
  BETTER_AUTH_SECRET: TEST_SECRET,
  BETTER_AUTH_URL: SITE_ORIGIN,
  GOOGLE_CLIENT_ID: undefined,
  GOOGLE_CLIENT_SECRET: undefined,
  SES_FROM_ADDRESS: undefined,
  AWS_REGION: "eu-north-1",
};

function signedCookie(token: string): string {
  const sig = createHmac("sha256", TEST_SECRET).update(token).digest("base64");
  return `${sessionCookieName(SITE_ORIGIN)}=${encodeURIComponent(`${token}.${sig}`)}`;
}

async function cleanup(): Promise<void> {
  const db = getDb();
  await db.user.deleteMany({
    where: { email: { endsWith: `@${TEST_EMAIL_DOMAIN}` } },
  });
}

async function createSignedInUser(prefix: string): Promise<{
  userId: string;
  cookie: string;
}> {
  const db = getDb();
  const userId = `u-${prefix}-${randomUUID()}`;
  const token = randomUUID().replaceAll("-", "");
  const now = new Date();
  await db.user.create({
    data: {
      id: userId,
      name: prefix,
      email: `${userId}@${TEST_EMAIL_DOMAIN}`,
      emailVerified: true,
      image: null,
      createdAt: now,
      updatedAt: now,
    },
  });
  await db.session.create({
    data: {
      id: `s-${randomUUID()}`,
      userId,
      token,
      expiresAt: new Date(now.getTime() + 86_400_000),
      createdAt: now,
      updatedAt: now,
    },
  });
  return { userId, cookie: signedCookie(token) };
}

function makeClientAttempt(
  levelId: string,
  seed: number,
  options: Readonly<{
    id?: string;
    sessionId?: string | null;
    sessionKind?: "level" | "review";
    answeredAt?: string;
    timeZone?: string | null;
    wrongAt?: readonly number[];
    forgeAllCorrect?: boolean;
  }> = {},
): Attempt {
  const level = levelById(levelId);
  const question = makeQuestion(levelId, seed);
  const wrongSet = new Set(options.wrongAt ?? []);
  const vocab =
    level.exercise === "melody"
      ? degreeAnswers(level.mode)
      : harmonyAnswers(level);
  const other = (expected: string) =>
    vocab.find((candidate) => candidate !== expected) ?? expected;

  const base = {
    id: options.id ?? randomUUID(),
    sessionId:
      options.sessionId === undefined ? randomUUID() : options.sessionId,
    sessionKind: options.sessionKind ?? ("level" as const),
    levelId,
    seed,
    generatorVersion: question.generatorVersion,
    key: formatKey(question.key),
    instrument: "piano" as const,
    responseTimeMs: 1800,
    cadenceReplays: 0,
    questionReplays: 1,
    answeredAt: options.answeredAt ?? new Date().toISOString(),
    timeZone:
      options.timeZone === undefined ? "Europe/London" : options.timeZone,
  };

  if (question.exercise === "melody") {
    const items = question.items.map((note, index) => {
      const askedDegree = question.answers[index] ?? "1";
      const given = wrongSet.has(index) ? other(askedDegree) : askedDegree;
      const realCorrect = given === askedDegree;
      return {
        position: index,
        asked: { degree: askedDegree, scalePosition: note.position },
        given,
        correct: options.forgeAllCorrect ? true : realCorrect,
      };
    });
    return {
      ...base,
      exercise: "melody",
      fullyCorrect: options.forgeAllCorrect
        ? true
        : items.every((i) => i.correct),
      items,
    };
  }

  const items = question.items.map((_chord, index) => {
    const askedNumeral = question.answers[index] ?? "I";
    const given = wrongSet.has(index) ? other(askedNumeral) : askedNumeral;
    const realCorrect = given === askedNumeral;
    return {
      position: index,
      asked: { numeral: askedNumeral },
      given,
      correct: options.forgeAllCorrect ? true : realCorrect,
    };
  });
  return {
    ...base,
    exercise: "harmony",
    fullyCorrect: options.forgeAllCorrect
      ? true
      : items.every((i) => i.correct),
    items,
  };
}

function postReq(
  body: unknown,
  cookie?: string,
  headers: Record<string, string> = {},
): Request {
  const hdrs: Record<string, string> = {
    Origin: SITE_ORIGIN,
    "Content-Type": "application/json",
    ...headers,
  };
  if (cookie !== undefined) hdrs.Cookie = cookie;
  return new Request(`${SITE_ORIGIN}/api/attempts`, {
    method: "POST",
    headers: hdrs,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

beforeEach(async () => {
  resetAuthForTests();
  resetServerRateLimitersForTests();
  await cleanup();
});

afterAll(async () => {
  resetAuthForTests();
  resetServerRateLimitersForTests();
  await cleanup();
  await resetDbForTests();
});

describe("POST /api/attempts and GET /api/progress", () => {
  it("stores a forged 'correct' attempt as wrong with server-regenerated marks", async () => {
    const auth = createAuthInstance(AUTH_ENV);
    const deps = { auth, siteOrigin: SITE_ORIGIN };
    const alice = await createSignedInUser("forge");
    const db = getDb();

    const forged = makeClientAttempt("melody-major-5", 101, {
      wrongAt: [1],
      forgeAllCorrect: true,
    });
    // Also tamper with the client's `asked` degree to prove the server ignores it.
    if (forged.exercise === "melody" && forged.items[1]) {
      forged.items[1].asked.degree = forged.items[1].given;
    }

    const res = await handlePostAttempts(
      postReq({ source: "live", attempts: [forged] }, alice.cookie),
      deps,
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      results: [{ id: forged.id, status: "stored" }],
    });

    const saved = await db.attempt.findUnique({
      where: { id: forged.id },
      include: { items: { orderBy: { position: "asc" } } },
    });
    const regenerated = makeQuestion("melody-major-5", 101);
    expect(saved?.userId).toBe(alice.userId);
    expect(saved?.fullyCorrect).toBe(false);
    expect(saved?.items.map((item) => item.correct)).toEqual([
      true,
      false,
      true,
    ]);
    expect(saved?.items.map((item) => item.asked)).toEqual([
      ...regenerated.answers,
    ]);
  });

  it("is idempotent on repeated batches and rejects another user's attempt id opaquely", async () => {
    const auth = createAuthInstance(AUTH_ENV);
    const deps = { auth, siteOrigin: SITE_ORIGIN };
    const alice = await createSignedInUser("alice");
    const bob = await createSignedInUser("bob");

    const attempt = makeClientAttempt("harmony-major-5", 55);
    const first = await handlePostAttempts(
      postReq({ source: "import", attempts: [attempt] }, alice.cookie),
      deps,
    );
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({
      results: [{ id: attempt.id, status: "stored" }],
    });

    // Sending the exact same batch again changes nothing and returns "duplicate".
    const second = await handlePostAttempts(
      postReq({ source: "import", attempts: [attempt] }, alice.cookie),
      deps,
    );
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual({
      results: [{ id: attempt.id, status: "duplicate" }],
    });

    // Bob submitting Alice's UUID gets an opaque "rejected" reason.
    const crossUser = await handlePostAttempts(
      postReq({ source: "live", attempts: [attempt] }, bob.cookie),
      deps,
    );
    expect(crossUser.status).toBe(200);
    expect(await crossUser.json()).toEqual({
      results: [{ id: attempt.id, status: "rejected", reason: "rejected" }],
    });

    // Alice still owns the sole row.
    const db = getDb();
    const row = await db.attempt.findUnique({ where: { id: attempt.id } });
    expect(row?.userId).toBe(alice.userId);
  });

  it("clamps out-of-range answered_at to received_at while keeping valid timestamps", async () => {
    const auth = createAuthInstance(AUTH_ENV);
    const deps = { auth, siteOrigin: SITE_ORIGIN };
    const alice = await createSignedInUser("time");
    const db = getDb();

    const now = new Date();
    const validTs = new Date(now.getTime() - 60_000).toISOString();
    const tooOldTs = new Date(
      now.getTime() - 400 * 24 * 60 * 60 * 1000,
    ).toISOString();
    const tooFutureTs = new Date(now.getTime() + 60 * 60 * 1000).toISOString();

    const validAttempt = makeClientAttempt("melody-major-1", 1, {
      answeredAt: validTs,
    });
    const oldAttempt = makeClientAttempt("melody-major-1", 2, {
      answeredAt: tooOldTs,
    });
    const futureAttempt = makeClientAttempt("melody-major-1", 3, {
      answeredAt: tooFutureTs,
    });

    const res = await handlePostAttempts(
      postReq(
        { source: "live", attempts: [validAttempt, oldAttempt, futureAttempt] },
        alice.cookie,
      ),
      deps,
    );
    expect(res.status).toBe(200);

    const savedValid = await db.attempt.findUnique({
      where: { id: validAttempt.id },
    });
    const savedOld = await db.attempt.findUnique({
      where: { id: oldAttempt.id },
    });
    const savedFuture = await db.attempt.findUnique({
      where: { id: futureAttempt.id },
    });

    expect(savedValid?.answeredAt.toISOString()).toBe(validTs);
    expect(savedOld?.answeredAt.toISOString()).toBe(
      savedOld?.receivedAt.toISOString(),
    );
    expect(savedFuture?.answeredAt.toISOString()).toBe(
      savedFuture?.receivedAt.toISOString(),
    );
  });

  it("enforces auth (401), origin (403), content-type (415), batch count (>100 -> 400) and size (>256KB -> 413)", async () => {
    const auth = createAuthInstance(AUTH_ENV);
    const deps = { auth, siteOrigin: SITE_ORIGIN };
    const alice = await createSignedInUser("limits");

    const one = makeClientAttempt("melody-major-1", 1);

    // Signed out -> 401
    expect(
      (
        await handlePostAttempts(
          postReq({ source: "live", attempts: [one] }),
          deps,
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await handleGetProgress(
          new Request(`${SITE_ORIGIN}/api/progress`),
          deps,
        )
      ).status,
    ).toBe(401);

    // Wrong origin -> 403
    expect(
      (
        await handlePostAttempts(
          postReq({ source: "live", attempts: [one] }, alice.cookie, {
            Origin: "https://evil.example",
          }),
          deps,
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await handleGetProgress(
          new Request(`${SITE_ORIGIN}/api/progress`, {
            headers: {
              Cookie: alice.cookie,
              Origin: "https://evil.example",
            },
          }),
          deps,
        )
      ).status,
    ).toBe(403);

    // Non-JSON content type -> 415
    expect(
      (
        await handlePostAttempts(
          postReq({ source: "live", attempts: [one] }, alice.cookie, {
            "Content-Type": "text/plain",
          }),
          deps,
        )
      ).status,
    ).toBe(415);

    // > 100 attempts -> 400
    const tooMany = Array.from({ length: 101 }, (_, i) =>
      makeClientAttempt("melody-major-1", i + 1),
    );
    expect(
      (
        await handlePostAttempts(
          postReq({ source: "import", attempts: tooMany }, alice.cookie),
          deps,
        )
      ).status,
    ).toBe(400);

    // > 256 KB body -> 413
    const hugeBody = `{"source":"live","attempts":[],"pad":"${"x".repeat(270_000)}"}`;
    expect(
      (await handlePostAttempts(postReq(hugeBody, alice.cookie), deps)).status,
    ).toBe(413);
  });

  it("rejects INT4 overflows with 400, deduplicates repeated IDs within one batch, and enforces per-user rate limits", async () => {
    const auth = createAuthInstance(AUTH_ENV);
    const deps = { auth, siteOrigin: SITE_ORIGIN };
    const alice = await createSignedInUser("batch-hardening");

    const overflowAttempt = {
      ...makeClientAttempt("melody-major-1", 1),
      responseTimeMs: MAX_INT4 + 1,
    };
    const overflowRes = await handlePostAttempts(
      postReq({ source: "live", attempts: [overflowAttempt] }, alice.cookie),
      deps,
    );
    expect(overflowRes.status).toBe(400);

    const dup = makeClientAttempt("melody-major-1", 2);
    const dupRes = await handlePostAttempts(
      postReq({ source: "live", attempts: [dup, dup] }, alice.cookie),
      deps,
    );
    expect(dupRes.status).toBe(200);
    expect(await dupRes.json()).toEqual({
      results: [
        { id: dup.id, status: "stored" },
        { id: dup.id, status: "duplicate" },
      ],
    });

    const limitedDeps = {
      ...deps,
      postRateLimiter: createRateLimiter({ windowMs: 60_000, max: 1 }),
    };
    expect(
      (
        await handlePostAttempts(
          postReq(
            {
              source: "live",
              attempts: [makeClientAttempt("melody-major-1", 3)],
            },
            alice.cookie,
          ),
          limitedDeps,
        )
      ).status,
    ).toBe(200);
    const blocked = await handlePostAttempts(
      postReq(
        { source: "live", attempts: [makeClientAttempt("melody-major-1", 4)] },
        alice.cookie,
      ),
      limitedDeps,
    );
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("cache-control")).toBe("no-store");
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThanOrEqual(
      1,
    );
  });

  it("matches computeLevelProgress on GET /api/progress and isolates users", async () => {
    const auth = createAuthInstance(AUTH_ENV);
    const deps = { auth, siteOrigin: SITE_ORIGIN };
    const alice = await createSignedInUser("progress-alice");
    const bob = await createSignedInUser("progress-bob");

    const sessionId = randomUUID();
    const seeds = questionSeeds(2026, SESSION_LENGTH);
    const attempts = seeds.map((seed, index) =>
      makeClientAttempt("melody-major-1", seed, {
        sessionId,
        wrongAt: index < 2 ? [0] : [],
        answeredAt: new Date(Date.now() - (10 - index) * 1000).toISOString(),
      }),
    );

    const postRes = await handlePostAttempts(
      postReq({ source: "live", attempts }, alice.cookie),
      deps,
    );
    expect(postRes.status).toBe(200);

    const aliceProgressRes = await handleGetProgress(
      new Request(`${SITE_ORIGIN}/api/progress`, {
        headers: { Cookie: alice.cookie },
      }),
      deps,
    );
    expect(aliceProgressRes.status).toBe(200);
    expect(aliceProgressRes.headers.get("cache-control")).toBe("no-store");
    expect(await aliceProgressRes.json()).toEqual({
      levels: computeLevelProgress(attempts),
    });

    // Bob sees empty progress, never Alice's.
    const bobProgressRes = await handleGetProgress(
      new Request(`${SITE_ORIGIN}/api/progress`, {
        headers: { Cookie: bob.cookie },
      }),
      deps,
    );
    expect(bobProgressRes.status).toBe(200);
    expect(await bobProgressRes.json()).toEqual({ levels: {} });
  });

  it("persists sessionKind and timeZone, updates user.timeZone to the latest seen, accepts legacy omitted fields, and rejects unknown time zones", async () => {
    const auth = createAuthInstance(AUTH_ENV);
    const deps = { auth, siteOrigin: SITE_ORIGIN };
    const alice = await createSignedInUser("tz-alice");
    const db = getDb();

    // Unknown timeZone -> 400
    const badTzAttempt = {
      ...makeClientAttempt("melody-major-1", 10),
      timeZone: "Mars/Olympus",
    };
    const badRes = await handlePostAttempts(
      postReq({ source: "live", attempts: [badTzAttempt] }, alice.cookie),
      deps,
    );
    expect(badRes.status).toBe(400);

    // Valid review attempt in Pacific/Auckland + earlier attempt in Europe/London + legacy migrated null timeZone.
    const olderLondon = makeClientAttempt("melody-major-1", 11, {
      sessionKind: "level",
      timeZone: "Europe/London",
      answeredAt: new Date(Date.now() - 120_000).toISOString(),
    });
    const newerAuckland = makeClientAttempt("melody-major-1", 12, {
      sessionKind: "review",
      timeZone: "Pacific/Auckland",
      answeredAt: new Date(Date.now() - 10_000).toISOString(),
    });
    const legacyNull = makeClientAttempt("melody-major-1", 13, {
      sessionKind: "level",
      timeZone: null,
      answeredAt: new Date(Date.now() - 5_000).toISOString(),
    });
    // Also accept a rolling-deploy payload that omits sessionKind and timeZone.
    const {
      sessionKind: _sk,
      timeZone: _tz,
      ...omittedLegacy
    } = makeClientAttempt("melody-major-1", 14);
    void _sk;
    void _tz;

    const okRes = await handlePostAttempts(
      postReq(
        {
          source: "live",
          attempts: [olderLondon, newerAuckland, legacyNull, omittedLegacy],
        },
        alice.cookie,
      ),
      deps,
    );
    expect(okRes.status).toBe(200);

    const savedReview = await db.attempt.findUnique({
      where: { id: newerAuckland.id },
    });
    expect(savedReview?.sessionKind).toBe("review");
    expect(savedReview?.timeZone).toBe("Pacific/Auckland");

    const savedOmitted = await db.attempt.findUnique({
      where: { id: omittedLegacy.id },
    });
    expect(savedOmitted?.sessionKind).toBe("level");
    expect(savedOmitted?.timeZone).toBeNull();

    // User's latest seen non-null timeZone is Pacific/Auckland (not clobbered by null).
    const updatedUser = await db.user.findUnique({
      where: { id: alice.userId },
      select: { dailyGoal: true, timeZone: true },
    });
    expect(updatedUser).toEqual({
      dailyGoal: 1,
      timeZone: "Pacific/Auckland",
    });
  });
});
