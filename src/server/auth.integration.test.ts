import { createHmac, randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { handleDeleteAccount, handleExportAccount } from "./account";
import {
  createAuthInstance,
  handleAuthRequest,
  resetAuthForTests,
  sessionCookieName,
} from "./auth";
import { getDb, resetDbForTests } from "./db";
import type { AuthEnv } from "./env";

// Integration tests for Better Auth, account deletion, data export, cookie
// flags, CF-Connecting-IP rate limiting and cross-origin refusal.

const TEST_SECRET =
  "test-secret-with-more-than-thirty-two-characters-0123456789";
const TEST_EMAIL_DOMAIN = "auth-int.example.test";

function makeSignedSessionCookie(token: string, secret: string): string {
  const sig = createHmac("sha256", secret).update(token).digest("base64");
  return encodeURIComponent(`${token}.${sig}`);
}

function makeAuthEnv(overrides: Partial<AuthEnv> = {}): AuthEnv {
  return {
    BETTER_AUTH_SECRET: TEST_SECRET,
    BETTER_AUTH_URL: "https://sonophile.co.uk",
    GOOGLE_CLIENT_ID: undefined,
    GOOGLE_CLIENT_SECRET: undefined,
    SES_FROM_ADDRESS: "noreply@sonophile.co.uk",
    AWS_REGION: "eu-north-1",
    ...overrides,
  };
}

async function cleanupAuthTestRows(): Promise<void> {
  const db = getDb();
  await db.user.deleteMany({
    where: { email: { endsWith: `@${TEST_EMAIL_DOMAIN}` } },
  });
  await db.verification.deleteMany({
    where: { value: { contains: TEST_EMAIL_DOMAIN } },
  });
}

async function seedUserAndSession(
  emailPrefix: string,
  env: AuthEnv,
): Promise<{ userId: string; email: string; cookieHeader: string }> {
  const db = getDb();
  const userId = `user-${randomUUID()}`;
  const email = `${emailPrefix}-${randomUUID()}@${TEST_EMAIL_DOMAIN}`;
  const token = randomUUID().replaceAll("-", "");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  await db.user.create({
    data: {
      id: userId,
      name: "Luke Test",
      email,
      emailVerified: true,
      image: null,
      createdAt: now,
      updatedAt: now,
    },
  });

  await db.session.create({
    data: {
      id: `sess-${randomUUID()}`,
      userId,
      token,
      expiresAt,
      createdAt: now,
      updatedAt: now,
    },
  });

  const cookieName = sessionCookieName(env.BETTER_AUTH_URL);
  const signed = makeSignedSessionCookie(token, env.BETTER_AUTH_SECRET);
  return { userId, email, cookieHeader: `${cookieName}=${signed}` };
}

beforeEach(async () => {
  resetAuthForTests();
  await cleanupAuthTestRows();
});

afterAll(async () => {
  resetAuthForTests();
  await cleanupAuthTestRows();
  await resetDbForTests();
});

describe("Better Auth integration", () => {
  it("completes magic-link sign-in with HttpOnly, Secure, SameSite=Lax cookies and null image", async () => {
    const sentLinks: { email: string; url: string }[] = [];
    const env = makeAuthEnv({ BETTER_AUTH_URL: "https://sonophile.co.uk" });
    const auth = createAuthInstance(env, {
      sendMagicLink: async ({ email, url }) => {
        sentLinks.push({ email, url });
      },
    });

    const email = `magic-${randomUUID()}@${TEST_EMAIL_DOMAIN}`;
    const sendRes = await auth.handler(
      new Request("https://sonophile.co.uk/api/auth/sign-in/magic-link", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://sonophile.co.uk",
          "CF-Connecting-IP": "198.51.100.10",
        },
        body: JSON.stringify({ email, callbackURL: "/practice" }),
      }),
    );

    expect(sendRes.status).toBe(200);
    expect(sentLinks).toHaveLength(1);
    expect(sentLinks[0]?.email).toBe(email);

    const verifyUrl = sentLinks[0]?.url;
    expect(verifyUrl).toBeDefined();
    if (verifyUrl === undefined) return;

    const verifyRes = await auth.handler(
      new Request(verifyUrl, {
        method: "GET",
        headers: { "CF-Connecting-IP": "198.51.100.10" },
      }),
    );
    expect(verifyRes.status).toBe(302);

    const setCookies = verifyRes.headers.getSetCookie();
    const sessionCookie = setCookies.find((c) =>
      c.startsWith("__Secure-better-auth.session_token="),
    );
    expect(sessionCookie).toBeDefined();
    expect(sessionCookie).toContain("HttpOnly");
    expect(sessionCookie).toContain("Secure");
    expect(sessionCookie).toContain("SameSite=Lax");
    expect(sessionCookie).toContain("Path=/");

    // Verify stored user has image === null.
    const db = getDb();
    const user = await db.user.findUnique({ where: { email } });
    expect(user).not.toBeNull();
    expect(user?.image).toBeNull();

    // Magic-link token is single-use: replaying it must not mint a second session.
    const replayRes = await auth.handler(
      new Request(verifyUrl, {
        method: "GET",
        headers: { "CF-Connecting-IP": "198.51.100.10" },
      }),
    );
    expect(
      replayRes.headers
        .getSetCookie()
        .some((c) => c.includes("session_token=") && !c.includes("Max-Age=0")),
    ).toBe(false);
  });

  it("refuses cross-origin auth requests", async () => {
    const env = makeAuthEnv({ BETTER_AUTH_URL: "https://sonophile.co.uk" });
    const auth = createAuthInstance(env, {
      sendMagicLink: async () => {},
    });
    const deps = { auth, siteOrigin: "https://sonophile.co.uk" };

    const crossOriginPost = await handleAuthRequest(
      new Request("https://sonophile.co.uk/api/auth/sign-in/magic-link", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://evil.example",
          "CF-Connecting-IP": "198.51.100.20",
        },
        body: JSON.stringify({
          email: `evil-${randomUUID()}@${TEST_EMAIL_DOMAIN}`,
        }),
      }),
      deps,
    );
    expect(crossOriginPost.status).toBe(403);
    expect(await crossOriginPost.json()).toMatchObject({
      error: "invalid_origin",
    });

    const crossOriginGet = await handleAuthRequest(
      new Request("https://sonophile.co.uk/api/auth/get-session", {
        method: "GET",
        headers: {
          Origin: "https://evil.example",
        },
      }),
      deps,
    );
    expect(crossOriginGet.status).toBe(403);

    const oversizedPost = await handleAuthRequest(
      new Request("https://sonophile.co.uk/api/auth/sign-in/magic-link", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://sonophile.co.uk",
        },
        body: JSON.stringify({ email: `${"a".repeat(70_000)}@example.com` }),
      }),
      deps,
    );
    expect(oversizedPost.status).toBe(413);
    expect(oversizedPost.headers.get("cache-control")).toBe("no-store");
  });

  it("rate-limits repeated sign-in requests per CF-Connecting-IP without blocking another IP", async () => {
    const env = makeAuthEnv({ BETTER_AUTH_URL: "https://sonophile.co.uk" });
    const auth = createAuthInstance(env, {
      sendMagicLink: async () => {},
    });

    const makeReq = (ip: string) =>
      auth.handler(
        new Request("https://sonophile.co.uk/api/auth/sign-in/magic-link", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: "https://sonophile.co.uk",
            "CF-Connecting-IP": ip,
          },
          body: JSON.stringify({
            email: `rate-${randomUUID()}@${TEST_EMAIL_DOMAIN}`,
          }),
        }),
      );

    // Custom rule on /sign-in/* allows at most 10 requests per 60s window.
    let saw429 = false;
    for (let i = 0; i < 12; i += 1) {
      const res = await makeReq("203.0.113.50");
      if (res.status === 429) {
        saw429 = true;
        break;
      }
    }
    expect(saw429).toBe(true);

    // A different client IP is unaffected.
    const otherIpRes = await makeReq("203.0.113.51");
    expect(otherIpRes.status).toBe(200);
  });

  it("exports strictly the signed-in user's own profile and attempts", async () => {
    const env = makeAuthEnv({ BETTER_AUTH_URL: "http://localhost:3000" });
    const auth = createAuthInstance(env, { sendMagicLink: async () => {} });
    const db = getDb();

    const alice = await seedUserAndSession("alice", env);
    const bob = await seedUserAndSession("bob", env);

    const aliceAttemptId = randomUUID();
    const bobAttemptId = randomUUID();

    await db.attempt.create({
      data: {
        id: aliceAttemptId,
        userId: alice.userId,
        sessionId: randomUUID(),
        exercise: "melody",
        levelId: "melody-major-1",
        seed: 5,
        generatorVersion: 1,
        key: "C major",
        instrument: "piano",
        fullyCorrect: true,
        responseTimeMs: 1000,
        cadenceReplays: 0,
        questionReplays: 0,
        answeredAt: new Date("2026-12-01T12:00:00.000Z"),
        source: "live",
        items: {
          create: [
            {
              position: 0,
              asked: "1",
              askedPosition: 0,
              given: "1",
              correct: true,
            },
          ],
        },
      },
    });
    await db.attempt.create({
      data: {
        id: bobAttemptId,
        userId: bob.userId,
        sessionId: null,
        exercise: "melody",
        levelId: "melody-major-1",
        seed: 6,
        generatorVersion: 1,
        key: "G major",
        instrument: "piano",
        fullyCorrect: false,
        responseTimeMs: 2000,
        cadenceReplays: 0,
        questionReplays: 0,
        answeredAt: new Date("2026-12-01T12:05:00.000Z"),
        source: "live",
      },
    });

    // Signed out -> 401
    const unauthRes = await handleExportAccount(
      new Request("http://localhost:3000/api/account/export"),
      { auth, siteOrigin: "http://localhost:3000" },
    );
    expect(unauthRes.status).toBe(401);

    // Cross-origin -> 403
    const crossOriginRes = await handleExportAccount(
      new Request("http://localhost:3000/api/account/export", {
        headers: {
          Cookie: alice.cookieHeader,
          Origin: "https://evil.example",
        },
      }),
      { auth, siteOrigin: "http://localhost:3000" },
    );
    expect(crossOriginRes.status).toBe(403);

    // Signed in -> 200 with ONLY Alice's profile & attempt
    const okRes = await handleExportAccount(
      new Request("http://localhost:3000/api/account/export", {
        headers: { Cookie: alice.cookieHeader },
      }),
      { auth, siteOrigin: "http://localhost:3000" },
    );
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("content-disposition")).toContain(
      "sonophile-data.json",
    );
    expect(okRes.headers.get("cache-control")).toBe("no-store");

    const body = (await okRes.json()) as {
      user: {
        id: string;
        email: string;
        dailyGoal: number;
        timeZone: string | null;
        image?: unknown;
      };
      attempts: Array<{
        id: string;
        sessionKind: string;
        timeZone: string | null;
        items: unknown[];
      }>;
    };
    expect(body.user.id).toBe(alice.userId);
    expect(body.user.email).toBe(alice.email);
    expect(body.user.dailyGoal).toBe(1);
    expect(body.user.timeZone).toBeNull();
    expect("image" in body.user).toBe(false);
    expect(body.attempts.map((a) => a.id)).toEqual([aliceAttemptId]);
    expect(body.attempts[0]?.sessionKind).toBe("level");
    expect(body.attempts[0]?.timeZone).toBeNull();
    expect(body.attempts[0]?.items).toHaveLength(1);
  });

  it("deletes user, sessions, accounts, verifications and attempts atomically on DELETE /api/account", async () => {
    const env = makeAuthEnv({ BETTER_AUTH_URL: "http://localhost:3000" });
    const auth = createAuthInstance(env, { sendMagicLink: async () => {} });
    const db = getDb();

    const alice = await seedUserAndSession("delete-alice", env);
    const bob = await seedUserAndSession("keep-bob", env);

    const aliceAttemptId = randomUUID();
    await db.attempt.create({
      data: {
        id: aliceAttemptId,
        userId: alice.userId,
        sessionId: randomUUID(),
        exercise: "melody",
        levelId: "melody-major-1",
        seed: 9,
        generatorVersion: 1,
        key: "D major",
        instrument: "piano",
        fullyCorrect: true,
        responseTimeMs: 900,
        cadenceReplays: 0,
        questionReplays: 0,
        answeredAt: new Date("2026-12-01T12:00:00.000Z"),
        source: "live",
        items: {
          create: [
            {
              position: 0,
              asked: "3",
              askedPosition: 2,
              given: "3",
              correct: true,
            },
          ],
        },
      },
    });
    await db.account.create({
      data: {
        id: `acc-${randomUUID()}`,
        accountId: "google-sub-123",
        providerId: "google",
        userId: alice.userId,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });

    // Wrong origin -> 403
    const wrongOrigin = await handleDeleteAccount(
      new Request("http://localhost:3000/api/account", {
        method: "DELETE",
        headers: {
          Cookie: alice.cookieHeader,
          Origin: "https://evil.example",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ confirmation: "DELETE" }),
      }),
      { auth, siteOrigin: "http://localhost:3000" },
    );
    expect(wrongOrigin.status).toBe(403);

    // Wrong confirmation -> 400
    const badConfirm = await handleDeleteAccount(
      new Request("http://localhost:3000/api/account", {
        method: "DELETE",
        headers: {
          Cookie: alice.cookieHeader,
          Origin: "http://localhost:3000",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ confirmation: "delete" }),
      }),
      { auth, siteOrigin: "http://localhost:3000" },
    );
    expect(badConfirm.status).toBe(400);

    // Valid DELETE -> 200 and wipes everything for Alice while preserving Bob
    const okDelete = await handleDeleteAccount(
      new Request("http://localhost:3000/api/account", {
        method: "DELETE",
        headers: {
          Cookie: alice.cookieHeader,
          Origin: "http://localhost:3000",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ confirmation: "DELETE" }),
      }),
      { auth, siteOrigin: "http://localhost:3000" },
    );
    expect(okDelete.status).toBe(200);
    expect(await okDelete.json()).toEqual({ deleted: true });

    expect(
      await db.user.findUnique({ where: { id: alice.userId } }),
    ).toBeNull();
    expect(await db.session.count({ where: { userId: alice.userId } })).toBe(0);
    expect(await db.account.count({ where: { userId: alice.userId } })).toBe(0);
    expect(await db.attempt.count({ where: { userId: alice.userId } })).toBe(0);
    expect(
      await db.attemptItem.count({ where: { attemptId: aliceAttemptId } }),
    ).toBe(0);

    // Bob is untouched
    expect(
      await db.user.findUnique({ where: { id: bob.userId } }),
    ).not.toBeNull();
  });
});
