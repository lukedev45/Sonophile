import { createHmac, randomUUID } from "node:crypto";
import { Pool } from "pg";

// Direct PostgreSQL + Better Auth cookie helper for Playwright E2E tests.
// Creates test users and sessions directly in PostgreSQL and signs the standard
// `better-auth.session_token` cookie with HMAC-SHA256, so zero test-only auth
// routes or bypass hooks ever ship in the app.

const DEFAULT_DATABASE_URL =
  "postgresql://sonophile:sonophile@127.0.0.1:5432/sonophile";
const DEFAULT_AUTH_SECRET =
  "local-e2e-test-secret-not-for-production-0123456789";
const E2E_BASE_URL = "http://localhost:3100";

let sharedPool: Pool | undefined;

function getPool(): Pool {
  if (sharedPool === undefined) {
    sharedPool = new Pool({
      connectionString: process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL,
      max: 3,
    });
  }
  return sharedPool;
}

function authSecret(): string {
  return process.env.BETTER_AUTH_SECRET ?? DEFAULT_AUTH_SECRET;
}

function signSessionToken(token: string): string {
  const sig = createHmac("sha256", authSecret()).update(token).digest("base64");
  return encodeURIComponent(`${token}.${sig}`);
}

export type PlaywrightCookie = Readonly<{
  name: string;
  value: string;
  url: string;
  httpOnly: boolean;
  sameSite: "Lax";
}>;

export type SeededE2EUser = Readonly<{
  userId: string;
  name: string;
  email: string;
  cookie: PlaywrightCookie;
}>;

/** Inserts a fresh user and signed session in PostgreSQL for Playwright. */
export async function createE2EUserAndSession(
  name: string,
  emailPrefix: string,
): Promise<SeededE2EUser> {
  const pool = getPool();
  const userId = `e2e-${randomUUID()}`;
  const email = `${emailPrefix}-${randomUUID()}@e2e.example.test`;
  const now = new Date();

  await pool.query(
    `INSERT INTO "user" ("id", "name", "email", "email_verified", "image", "created_at", "updated_at")
     VALUES ($1, $2, $3, true, NULL, $4, $4)`,
    [userId, name, email, now],
  );

  const cookie = await addSessionForUser(userId);
  return { userId, name, email, cookie };
}

/** Adds an independent session cookie for an existing user (second device). */
export async function addSessionForUser(
  userId: string,
): Promise<PlaywrightCookie> {
  const pool = getPool();
  const sessionId = `e2e-sess-${randomUUID()}`;
  const token = randomUUID().replaceAll("-", "");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  await pool.query(
    `INSERT INTO "session" ("id", "expires_at", "token", "created_at", "updated_at", "user_id")
     VALUES ($1, $2, $3, $4, $4, $5)`,
    [sessionId, expiresAt, token, now, userId],
  );

  return {
    name: "better-auth.session_token",
    value: signSessionToken(token),
    url: E2E_BASE_URL,
    httpOnly: true,
    sameSite: "Lax",
  };
}

export type StoredAttemptRow = Readonly<{
  id: string;
  userId: string;
  fullyCorrect: boolean;
  items: readonly Readonly<{
    position: number;
    asked: string;
    given: string;
    correct: boolean;
  }>[];
}>;

/** Reads an attempt and its items directly from PostgreSQL for verification. */
export async function getStoredAttempt(
  attemptId: string,
): Promise<StoredAttemptRow | null> {
  const pool = getPool();
  const attemptRes = await pool.query<{
    id: string;
    user_id: string;
    fully_correct: boolean;
  }>(
    `SELECT "id", "user_id", "fully_correct" FROM "attempts" WHERE "id" = $1`,
    [attemptId],
  );
  const row = attemptRes.rows[0];
  if (row === undefined) return null;

  const itemsRes = await pool.query<{
    position: number;
    asked: string;
    given: string;
    correct: boolean;
  }>(
    `SELECT "position", "asked", "given", "correct"
     FROM "attempt_items" WHERE "attempt_id" = $1 ORDER BY "position" ASC`,
    [attemptId],
  );

  return {
    id: row.id,
    userId: row.user_id,
    fullyCorrect: row.fully_correct,
    items: itemsRes.rows,
  };
}

export type UserRowCounts = Readonly<{
  users: number;
  sessions: number;
  attempts: number;
  items: number;
}>;

/** Counts every row remaining in PostgreSQL for a user (used after deletion). */
export async function countUserRows(userId: string): Promise<UserRowCounts> {
  const pool = getPool();
  const [users, sessions, attempts, items] = await Promise.all([
    pool.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM "user" WHERE "id" = $1`,
      [userId],
    ),
    pool.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM "session" WHERE "user_id" = $1`,
      [userId],
    ),
    pool.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM "attempts" WHERE "user_id" = $1`,
      [userId],
    ),
    pool.query<{ count: string }>(
      `SELECT count(*)::text AS count
       FROM "attempt_items" ai
       JOIN "attempts" a ON a."id" = ai."attempt_id"
       WHERE a."user_id" = $1`,
      [userId],
    ),
  ]);

  return {
    users: Number(users.rows[0]?.count ?? 0),
    sessions: Number(sessions.rows[0]?.count ?? 0),
    attempts: Number(attempts.rows[0]?.count ?? 0),
    items: Number(items.rows[0]?.count ?? 0),
  };
}

/** Deletes a test user (cascades sessions, accounts, attempts and items). */
export async function cleanupE2EUser(userId: string): Promise<void> {
  await getPool().query(`DELETE FROM "user" WHERE "id" = $1`, [userId]);
}

/** Closes the shared Playwright PostgreSQL pool. */
export async function closeE2EDb(): Promise<void> {
  if (sharedPool !== undefined) {
    const pool = sharedPool;
    sharedPool = undefined;
    await pool.end();
  }
}
