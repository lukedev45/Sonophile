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
import {
  type Attempt,
  meReviewResponseSchema,
  meSummaryResponseSchema,
  openGuestStore,
  selectGuestReviewQuestions,
  summarizeGuestProgress,
  summarizeGuestSession,
} from "@/progress";
import { formatKey } from "@/theory";
import { handlePostAttempts } from "./attempts";
import {
  createAuthInstance,
  resetAuthForTests,
  sessionCookieName,
} from "./auth";
import { getDb, resetDbForTests } from "./db";
import type { AuthEnv } from "./env";
import { getUserDailyGoal, handlePutMeGoal } from "./goal";
import { resetServerRateLimitersForTests } from "./rate-limit";
import { handleGetMeReview } from "./review";
import { handleGetMeSummary, loadUserSummary } from "./summary";

// Integration tests for GET /api/me/summary against real PostgreSQL 18:
// - browser guest summary and server summary match identically on the same attempts
// - accounts only count server-checked attempts (forged marks yield 0 XP)
// - auth, origin and query validation (401/403/400/no-store)
// - 10,000-attempt performance check

const TEST_SECRET = "summary-test-secret-at-least-thirty-two-characters-long";
const SITE_ORIGIN = "http://localhost:3000";
const TEST_EMAIL_DOMAIN = "summary-int.example.test";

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

async function createSignedInUser(
  prefix: string,
  dailyGoal: 1 | 2 | 3 = 1,
): Promise<{ userId: string; cookie: string }> {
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
      dailyGoal,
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
    sessionId: string | null;
    sessionKind?: "level" | "review";
    answeredAt: string;
    timeZone: string | null;
    wrongAt?: readonly number[];
    forgeAllCorrect?: boolean;
  }>,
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
    id: randomUUID(),
    sessionId: options.sessionId,
    sessionKind: options.sessionKind ?? ("level" as const),
    levelId,
    seed,
    generatorVersion: question.generatorVersion,
    key: formatKey(question.key),
    instrument: "piano" as const,
    responseTimeMs: 1500,
    cadenceReplays: 0,
    questionReplays: 0,
    answeredAt: options.answeredAt,
    timeZone: options.timeZone,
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

function makeMemoryGuestStore() {
  const map = new Map<string, string>();
  return openGuestStore(() => ({
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  }));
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

describe("GET /api/me/summary", () => {
  it("produces the exact same summary and sessionOutcome on server and browser for identical attempts", async () => {
    const auth = createAuthInstance(AUTH_ENV);
    const fixedNow = new Date("2026-12-03T12:00:00.000Z");
    const deps = { auth, siteOrigin: SITE_ORIGIN, now: () => fixedNow };
    const alice = await createSignedInUser("parity", 2);

    // Build a realistic multi-day history:
    // 1. Yesterday in Pacific/Auckland: passing melody-major-1 session (8/10)
    // 2. Today in Pacific/Auckland: harmony-major-1 session (9/10) + review session (10/10)
    // 3. One legacy attempt with null timeZone and null sessionId
    const day1Session = randomUUID();
    const day2Harmony = randomUUID();
    const day2Review = randomUUID();

    const day1Attempts = questionSeeds(100, SESSION_LENGTH).map((seed, index) =>
      makeClientAttempt("melody-major-1", seed, {
        sessionId: day1Session,
        sessionKind: "level",
        // 2026-12-02T00:10Z in Pacific/Auckland (UTC+13) -> 2026-12-02 (day before Auckland Dec 4? Wait: fixedNow 2026-12-03T12:00Z = 2026-12-04 01:00 NZDT!)
        answeredAt: new Date(Date.UTC(2026, 11, 2, 12, index, 0)).toISOString(), // 2026-12-03 in Auckland
        timeZone: "Pacific/Auckland",
        wrongAt: index < 2 ? [0] : [],
      }),
    );

    const day2HarmonyAttempts = questionSeeds(200, SESSION_LENGTH).map(
      (seed, index) =>
        makeClientAttempt("harmony-major-1", seed, {
          sessionId: day2Harmony,
          sessionKind: "level",
          answeredAt: new Date(
            Date.UTC(2026, 11, 3, 11, index, 0),
          ).toISOString(), // 2026-12-04 00:xx in Auckland (same day as fixedNow!)
          timeZone: "Pacific/Auckland",
          wrongAt: index === 0 ? [0] : [],
        }),
    );

    const day2ReviewAttempts = questionSeeds(300, SESSION_LENGTH).map(
      (seed, index) =>
        makeClientAttempt("melody-major-1", seed, {
          sessionId: day2Review,
          sessionKind: "review",
          answeredAt: new Date(
            Date.UTC(2026, 11, 3, 11, 30 + index, 0),
          ).toISOString(),
          timeZone: "Pacific/Auckland",
        }),
    );

    const legacyAttempt = makeClientAttempt("melody-major-2", 77, {
      sessionId: null,
      sessionKind: "level",
      answeredAt: new Date(Date.UTC(2026, 11, 3, 11, 50, 0)).toISOString(),
      timeZone: null,
    });

    const allAttempts: Attempt[] = [
      ...day1Attempts,
      ...day2HarmonyAttempts,
      ...day2ReviewAttempts,
      legacyAttempt,
    ];

    // Upload to PostgreSQL through POST /api/attempts.
    const uploadRes = await handlePostAttempts(
      new Request(`${SITE_ORIGIN}/api/attempts`, {
        method: "POST",
        headers: {
          Origin: SITE_ORIGIN,
          "Content-Type": "application/json",
          Cookie: alice.cookie,
        },
        body: JSON.stringify({ source: "live", attempts: allAttempts }),
      }),
      deps,
    );
    expect(uploadRes.status).toBe(200);

    // Save the exact same attempts into browser guest storage.
    const guestStore = makeMemoryGuestStore();
    guestStore.setDailyGoal(2);
    for (const attempt of allAttempts) {
      guestStore.save(attempt);
    }

    const browserSummary = summarizeGuestProgress(guestStore, {
      now: fixedNow,
      timeZone: "Pacific/Auckland",
    });
    const browserOutcome = summarizeGuestSession(guestStore, day2Review, {
      now: fixedNow,
      timeZone: "Pacific/Auckland",
    });

    const serverRes = await handleGetMeSummary(
      new Request(
        `${SITE_ORIGIN}/api/me/summary?timeZone=Pacific%2FAuckland&sessionId=${day2Review}`,
        {
          headers: { Cookie: alice.cookie },
        },
      ),
      deps,
    );
    expect(serverRes.status).toBe(200);
    expect(serverRes.headers.get("cache-control")).toBe("no-store");

    const parsed = meSummaryResponseSchema.parse(await serverRes.json());
    expect(parsed.summary).toEqual(browserSummary);
    expect(parsed.sessionOutcome).toEqual(browserOutcome);
    expect(parsed.summary.currentStreak).toBe(2);
    expect(parsed.summary.dailyGoal).toEqual({
      target: 2,
      sessionsToday: 2,
      met: true,
    });
  });

  it("derives account XP strictly from server-checked marks, ignoring forged client flags", async () => {
    const auth = createAuthInstance(AUTH_ENV);
    const fixedNow = new Date("2026-12-03T12:00:00.000Z");
    const deps = { auth, siteOrigin: SITE_ORIGIN, now: () => fixedNow };
    const alice = await createSignedInUser("forged-xp");

    const forged = makeClientAttempt("melody-major-1", 42, {
      sessionId: randomUUID(),
      answeredAt: fixedNow.toISOString(),
      timeZone: "UTC",
      wrongAt: [0],
      forgeAllCorrect: true,
    });

    await handlePostAttempts(
      new Request(`${SITE_ORIGIN}/api/attempts`, {
        method: "POST",
        headers: {
          Origin: SITE_ORIGIN,
          "Content-Type": "application/json",
          Cookie: alice.cookie,
        },
        body: JSON.stringify({ source: "live", attempts: [forged] }),
      }),
      deps,
    );

    const res = await handleGetMeSummary(
      new Request(`${SITE_ORIGIN}/api/me/summary?timeZone=UTC`, {
        headers: { Cookie: alice.cookie },
      }),
      deps,
    );
    expect(res.status).toBe(200);
    const body = meSummaryResponseSchema.parse(await res.json());
    expect(body.summary.totalAttempts).toBe(1);
    expect(body.summary.totalXp).toBe(0);
    expect(body.summary.xpToday).toBe(0);
  });

  it("enforces auth (401), origin (403) and query parameter validation (400)", async () => {
    const auth = createAuthInstance(AUTH_ENV);
    const deps = { auth, siteOrigin: SITE_ORIGIN };
    const alice = await createSignedInUser("guards");

    expect(
      (
        await handleGetMeSummary(
          new Request(`${SITE_ORIGIN}/api/me/summary`),
          deps,
        )
      ).status,
    ).toBe(401);

    expect(
      (
        await handleGetMeSummary(
          new Request(`${SITE_ORIGIN}/api/me/summary`, {
            headers: {
              Cookie: alice.cookie,
              Origin: "https://evil.example",
            },
          }),
          deps,
        )
      ).status,
    ).toBe(403);

    expect(
      (
        await handleGetMeSummary(
          new Request(`${SITE_ORIGIN}/api/me/summary?timeZone=Mars%2FOlympus`, {
            headers: { Cookie: alice.cookie },
          }),
          deps,
        )
      ).status,
    ).toBe(400);

    expect(
      (
        await handleGetMeSummary(
          new Request(`${SITE_ORIGIN}/api/me/summary?sessionId=not-a-uuid`, {
            headers: { Cookie: alice.cookie },
          }),
          deps,
        )
      ).status,
    ).toBe(400);
  });

  it("computes summary cleanly for 1,000 sessions (10,000 attempts) without cache tables", async () => {
    const alice = await createSignedInUser("perf-10k");
    const db = getDb();
    const baseMs = Date.UTC(2026, 10, 1, 9, 0, 0);

    // Bulk insert 10,000 attempts + 10,000 items (1,000 sessions across 30 days).
    const attemptRows = [];
    const itemRows = [];
    for (let s = 0; s < 1_000; s += 1) {
      const sessionId = randomUUID();
      const dayOffset = s % 30;
      for (let q = 0; q < 10; q += 1) {
        const id = randomUUID();
        const answeredAt = new Date(
          baseMs + dayOffset * 86_400_000 + s * 100 + q * 10,
        );
        attemptRows.push({
          id,
          userId: alice.userId,
          sessionId,
          sessionKind: "level",
          exercise: "melody",
          levelId: "melody-major-1",
          seed: q + 1,
          generatorVersion: 1,
          key: "C major",
          instrument: "piano",
          fullyCorrect: true,
          responseTimeMs: 1000,
          cadenceReplays: 0,
          questionReplays: 0,
          answeredAt,
          timeZone: "Europe/London",
          source: "live",
        });
        itemRows.push({
          attemptId: id,
          position: 0,
          asked: "1",
          askedPosition: 0,
          given: "1",
          correct: true,
        });
      }
    }

    await db.attempt.createMany({ data: attemptRows });
    await db.attemptItem.createMany({ data: itemRows });

    const startedAt = performance.now();
    const result = await loadUserSummary(alice.userId, {
      timeZone: "Europe/London",
      now: new Date("2026-11-30T18:00:00.000Z"),
    });
    const elapsedMs = performance.now() - startedAt;

    expect(result).not.toBeNull();
    expect(result?.summary.totalAttempts).toBe(10_000);
    expect(result?.summary.levels["melody-major-1"]?.sessionsFinished).toBe(
      1_000,
    );
    expect(result?.summary.currentStreak).toBe(30);
    // Sanity check that recomputing 10k attempts stays well within practical bounds.
    expect(elapsedMs).toBeLessThan(5_000);
  }, 30_000);

  it("updates a signed-in user's dailyGoal via PUT /api/me/goal and returns updated goal progress immediately", async () => {
    const auth = createAuthInstance(AUTH_ENV);
    const fixedNow = new Date("2026-12-03T12:00:00.000Z");
    const deps = { auth, siteOrigin: SITE_ORIGIN, now: () => fixedNow };
    const alice = await createSignedInUser("goal-alice", 1);

    // Finish 1 session today.
    const sessionId = randomUUID();
    const attempts = questionSeeds(500, SESSION_LENGTH).map((seed, index) =>
      makeClientAttempt("melody-major-1", seed, {
        sessionId,
        answeredAt: new Date(Date.UTC(2026, 11, 3, 10, index, 0)).toISOString(),
        timeZone: "Europe/London",
      }),
    );
    await handlePostAttempts(
      new Request(`${SITE_ORIGIN}/api/attempts`, {
        method: "POST",
        headers: {
          Origin: SITE_ORIGIN,
          "Content-Type": "application/json",
          Cookie: alice.cookie,
        },
        body: JSON.stringify({ source: "live", attempts }),
      }),
      deps,
    );

    // Invalid goal -> 400
    const badGoal = await handlePutMeGoal(
      new Request(`${SITE_ORIGIN}/api/me/goal`, {
        method: "PUT",
        headers: {
          Origin: SITE_ORIGIN,
          "Content-Type": "application/json",
          Cookie: alice.cookie,
        },
        body: JSON.stringify({ dailyGoal: 5 }),
      }),
      deps,
    );
    expect(badGoal.status).toBe(400);

    // Update goal to 2 -> met flips to false immediately with sessionsToday === 1.
    const ok = await handlePutMeGoal(
      new Request(`${SITE_ORIGIN}/api/me/goal`, {
        method: "PUT",
        headers: {
          Origin: SITE_ORIGIN,
          "Content-Type": "application/json",
          Cookie: alice.cookie,
        },
        body: JSON.stringify({ dailyGoal: 2, timeZone: "Europe/London" }),
      }),
      deps,
    );
    expect(ok.status).toBe(200);
    expect(ok.headers.get("cache-control")).toBe("no-store");
    const body = meSummaryResponseSchema.parse(await ok.json());
    expect(body.summary.dailyGoal).toEqual({
      target: 2,
      sessionsToday: 1,
      met: false,
    });
    expect(await getUserDailyGoal(alice.userId)).toBe(2);
  });
});

describe("GET /api/me/review", () => {
  it("enforces auth, validates query params, checks 50-item threshold, matches browser selection, and round-trips through POST /api/attempts", async () => {
    const auth = createAuthInstance(AUTH_ENV);
    const fixedNow = new Date("2026-12-03T12:00:00.000Z");
    const deps = { auth, siteOrigin: SITE_ORIGIN, now: () => fixedNow };
    const alice = await createSignedInUser("review", 1);

    // Unauthenticated -> 401
    const unauth = await handleGetMeReview(
      new Request(`${SITE_ORIGIN}/api/me/review?skillId=harmony-major`),
      deps,
    );
    expect(unauth.status).toBe(401);

    // Invalid skillId / seed / timeZone -> 400
    expect(
      (
        await handleGetMeReview(
          new Request(`${SITE_ORIGIN}/api/me/review?skillId=nope`, {
            headers: { Cookie: alice.cookie },
          }),
          deps,
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await handleGetMeReview(
          new Request(
            `${SITE_ORIGIN}/api/me/review?skillId=harmony-major&seed=abc`,
            { headers: { Cookie: alice.cookie } },
          ),
          deps,
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await handleGetMeReview(
          new Request(
            `${SITE_ORIGIN}/api/me/review?skillId=harmony-major&timeZone=Mars/Phobos`,
            { headers: { Cookie: alice.cookie } },
          ),
          deps,
        )
      ).status,
    ).toBe(400);

    // Under 50 items -> reviewAvailable: false
    const lockedRes = await handleGetMeReview(
      new Request(
        `${SITE_ORIGIN}/api/me/review?skillId=harmony-major&seed=2026`,
        { headers: { Cookie: alice.cookie } },
      ),
      deps,
    );
    expect(lockedRes.status).toBe(200);
    const lockedBody = meReviewResponseSchema.parse(await lockedRes.json());
    expect(lockedBody.reviewAvailable).toBe(false);
    expect(lockedBody.questions).toEqual([]);

    // Upload 5 passing harmony sessions across levels 1..4 (50+ items total,
    // unlocking levels 1..5 while keeping level 6 locked).
    const seedAttempts: Attempt[] = [];
    for (let levelNumber = 1; levelNumber <= 5; levelNumber += 1) {
      const levelId = `harmony-major-${Math.min(levelNumber, 4)}`;
      const sessionId = randomUUID();
      const seeds = questionSeeds(500 + levelNumber, SESSION_LENGTH);
      seeds.forEach((seed, idx) => {
        seedAttempts.push(
          makeClientAttempt(levelId, seed, {
            sessionId,
            sessionKind: "level",
            answeredAt: new Date(
              Date.UTC(2026, 11, 2, 10, levelNumber * 10 + idx),
            ).toISOString(),
            timeZone: "UTC",
            wrongAt: idx === 0 ? [0] : [],
          }),
        );
      });
    }

    const uploadSeed = await handlePostAttempts(
      new Request(`${SITE_ORIGIN}/api/attempts`, {
        method: "POST",
        headers: {
          Origin: SITE_ORIGIN,
          "Content-Type": "application/json",
          Cookie: alice.cookie,
        },
        body: JSON.stringify({ source: "live", attempts: seedAttempts }),
      }),
      deps,
    );
    expect(uploadSeed.status).toBe(200);

    // Server review selection matches browser guest selection byte-for-byte.
    const guestStore = makeMemoryGuestStore();
    for (const attempt of seedAttempts) guestStore.save(attempt);
    const browserQuestions = selectGuestReviewQuestions(
      guestStore,
      "harmony-major",
      2026,
      { now: fixedNow, timeZone: "UTC" },
    );

    const reviewRes = await handleGetMeReview(
      new Request(
        `${SITE_ORIGIN}/api/me/review?skillId=harmony-major&seed=2026&timeZone=UTC`,
        { headers: { Cookie: alice.cookie } },
      ),
      deps,
    );
    expect(reviewRes.status).toBe(200);
    expect(reviewRes.headers.get("cache-control")).toBe("no-store");
    const reviewBody = meReviewResponseSchema.parse(await reviewRes.json());
    expect(reviewBody.reviewAvailable).toBe(true);
    expect(reviewBody.questions).toEqual(browserQuestions);
    expect(reviewBody.questions).toHaveLength(10);

    // Play and upload all 10 selected review questions through POST /api/attempts
    // with sessionKind: "review" -> all 10 pass unchanged recheckAnswers and
    // finish a review session in GET /api/me/summary without passing level 5.
    const reviewSessionId = randomUUID();
    const reviewAttempts = reviewBody.questions.map((spec, idx) =>
      makeClientAttempt(spec.levelId, spec.seed, {
        sessionId: reviewSessionId,
        sessionKind: "review",
        answeredAt: new Date(Date.UTC(2026, 11, 3, 11, idx, 0)).toISOString(),
        timeZone: "UTC",
      }),
    );

    const uploadReview = await handlePostAttempts(
      new Request(`${SITE_ORIGIN}/api/attempts`, {
        method: "POST",
        headers: {
          Origin: SITE_ORIGIN,
          "Content-Type": "application/json",
          Cookie: alice.cookie,
        },
        body: JSON.stringify({ source: "live", attempts: reviewAttempts }),
      }),
      deps,
    );
    expect(uploadReview.status).toBe(200);
    const uploadJson = (await uploadReview.json()) as {
      results: Array<{ status: string }>;
    };
    expect(uploadJson.results.every((r) => r.status === "stored")).toBe(true);

    const summaryAfter = await loadUserSummary(alice.userId, {
      timeZone: "UTC",
      sessionId: reviewSessionId,
      now: fixedNow,
    });
    expect(summaryAfter?.sessionOutcome?.sessionKind).toBe("review");
    expect(summaryAfter?.sessionOutcome?.finished).toBe(true);
    expect(summaryAfter?.sessionOutcome?.sessionXp).toBe(5);
    expect(summaryAfter?.sessionOutcome?.firstPassXp).toBe(0);
    expect(summaryAfter?.summary.dailyGoal.sessionsToday).toBe(1);
    expect(summaryAfter?.summary.levels["harmony-major-5"]?.passed).toBe(false);
    expect(summaryAfter?.summary.levels["harmony-major-6"]?.status).toBe(
      "locked",
    );
  });
});
