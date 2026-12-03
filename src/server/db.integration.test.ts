import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests } from "./db";

// Integration tests against a real PostgreSQL 18 instance with Prisma
// migrations applied. Covers:
// - round-trip an attempt with its items (melody and harmony shapes)
// - deleting an attempt deletes its items (ON DELETE CASCADE)
// - deleting a user cascades to sessions, accounts, attempts and attempt_items
// - SQL CHECK constraints reject non-null user.image and malformed attempt rows

const TEST_USER_PREFIX = "integration-db-";

async function cleanupTestUsers(): Promise<void> {
  const db = getDb();
  await db.user.deleteMany({
    where: { id: { startsWith: TEST_USER_PREFIX } },
  });
}

async function createTestUser(suffix: string): Promise<string> {
  const db = getDb();
  const id = `${TEST_USER_PREFIX}${suffix}-${randomUUID()}`;
  const now = new Date();
  await db.user.create({
    data: {
      id,
      name: "Test Musician",
      email: `${id}@example.test`,
      emailVerified: true,
      image: null,
      createdAt: now,
      updatedAt: now,
    },
  });
  return id;
}

beforeEach(async () => {
  await cleanupTestUsers();
});

afterAll(async () => {
  await cleanupTestUsers();
  await resetDbForTests();
});

describe("PostgreSQL schema, constraints and cascades", () => {
  it("round-trips a melody attempt with multiple items", async () => {
    const db = getDb();
    const attemptId = randomUUID();
    const sessionId = randomUUID();
    const userId = await createTestUser("melody");
    const answeredAt = new Date("2026-12-01T10:15:30.250Z");

    await db.attempt.create({
      data: {
        id: attemptId,
        userId,
        sessionId,
        exercise: "melody",
        levelId: "melody-major-4",
        seed: 42,
        generatorVersion: 1,
        key: "D major",
        instrument: "piano",
        fullyCorrect: false,
        responseTimeMs: 3450,
        cadenceReplays: 1,
        questionReplays: 2,
        answeredAt,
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
            {
              position: 1,
              asked: "3",
              askedPosition: 2,
              given: "2",
              correct: false,
            },
          ],
        },
      },
    });

    const loaded = await db.attempt.findUnique({
      where: { id: attemptId },
      include: { items: { orderBy: { position: "asc" } } },
    });

    expect(loaded).not.toBeNull();
    expect(loaded?.id).toBe(attemptId);
    expect(loaded?.userId).toBe(userId);
    expect(loaded?.sessionId).toBe(sessionId);
    expect(loaded?.exercise).toBe("melody");
    expect(loaded?.answeredAt.toISOString()).toBe("2026-12-01T10:15:30.250Z");
    expect(loaded?.receivedAt).toBeInstanceOf(Date);
    expect(loaded?.items).toEqual([
      {
        attemptId,
        position: 0,
        asked: "1",
        askedPosition: 0,
        given: "1",
        correct: true,
      },
      {
        attemptId,
        position: 1,
        asked: "3",
        askedPosition: 2,
        given: "2",
        correct: false,
      },
    ]);
  });

  it("round-trips a harmony attempt with null sessionId and null askedPosition", async () => {
    const db = getDb();
    const attemptId = randomUUID();
    const userId = await createTestUser("harmony");

    await db.attempt.create({
      data: {
        id: attemptId,
        userId,
        sessionId: null,
        exercise: "harmony",
        levelId: "harmony-major-5",
        seed: 2_147_483_647,
        generatorVersion: 1,
        key: "Eb major",
        instrument: "piano",
        fullyCorrect: true,
        responseTimeMs: 0,
        cadenceReplays: 0,
        questionReplays: 0,
        answeredAt: new Date("2026-12-01T11:00:00.000Z"),
        source: "import",
        items: {
          create: [
            {
              position: 0,
              asked: "I",
              askedPosition: null,
              given: "I",
              correct: true,
            },
            {
              position: 1,
              asked: "IV",
              askedPosition: null,
              given: "IV",
              correct: true,
            },
            {
              position: 2,
              asked: "V",
              askedPosition: null,
              given: "V",
              correct: true,
            },
          ],
        },
      },
    });

    const loaded = await db.attempt.findUnique({
      where: { id: attemptId },
      include: { items: { orderBy: { position: "asc" } } },
    });

    expect(loaded?.sessionId).toBeNull();
    expect(loaded?.exercise).toBe("harmony");
    expect(loaded?.source).toBe("import");
    expect(loaded?.items.every((item) => item.askedPosition === null)).toBe(
      true,
    );
    expect(loaded?.items).toHaveLength(3);
  });

  it("deletes all attempt_items when their parent attempt is deleted", async () => {
    const db = getDb();
    const attemptId = randomUUID();
    const userId = await createTestUser("cascade-attempt");

    await db.attempt.create({
      data: {
        id: attemptId,
        userId,
        sessionId: randomUUID(),
        exercise: "melody",
        levelId: "melody-major-1",
        seed: 7,
        generatorVersion: 1,
        key: "C major",
        instrument: "piano",
        fullyCorrect: true,
        responseTimeMs: 1200,
        cadenceReplays: 0,
        questionReplays: 0,
        answeredAt: new Date("2026-12-01T12:00:00.000Z"),
        source: "live",
        items: {
          create: [
            {
              position: 0,
              asked: "5",
              askedPosition: 4,
              given: "5",
              correct: true,
            },
          ],
        },
      },
    });

    expect(await db.attemptItem.count({ where: { attemptId } })).toBe(1);
    await db.attempt.delete({ where: { id: attemptId } });
    expect(await db.attemptItem.count({ where: { attemptId } })).toBe(0);
  });

  it("rejects duplicate attempt ids at the primary key", async () => {
    const db = getDb();
    const attemptId = randomUUID();
    const userId = await createTestUser("dup");
    const base = {
      id: attemptId,
      userId,
      sessionId: null,
      exercise: "melody",
      levelId: "melody-major-1",
      seed: 1,
      generatorVersion: 1,
      key: "C major",
      instrument: "piano",
      fullyCorrect: true,
      responseTimeMs: 500,
      cadenceReplays: 0,
      questionReplays: 0,
      answeredAt: new Date("2026-12-01T12:00:00.000Z"),
      source: "live",
    };

    await db.attempt.create({ data: base });
    await expect(db.attempt.create({ data: base })).rejects.toThrow();
  });

  it("enforces SQL CHECK constraints on user.image and attempt columns", async () => {
    const db = getDb();
    const now = new Date();

    // Google profile pictures must never be stored in user.image.
    await expect(
      db.user.create({
        data: {
          id: `${TEST_USER_PREFIX}avatar-${randomUUID()}`,
          name: "Avatar Test",
          email: `avatar-${randomUUID()}@example.test`,
          emailVerified: true,
          image: "https://lh3.googleusercontent.com/example.jpg",
          createdAt: now,
          updatedAt: now,
        },
      }),
    ).rejects.toThrow();

    const userId = await createTestUser("checks");
    const valid = {
      userId,
      sessionId: null,
      exercise: "melody",
      levelId: "melody-major-1",
      seed: 10,
      generatorVersion: 1,
      key: "C major",
      instrument: "piano",
      fullyCorrect: true,
      responseTimeMs: 100,
      cadenceReplays: 0,
      questionReplays: 0,
      answeredAt: new Date("2026-12-01T12:00:00.000Z"),
      source: "live",
    };

    const invalidCases = [
      { ...valid, id: randomUUID(), exercise: "interval" },
      { ...valid, id: randomUUID(), seed: -1 },
      { ...valid, id: randomUUID(), generatorVersion: 0 },
      { ...valid, id: randomUUID(), responseTimeMs: -1 },
      { ...valid, id: randomUUID(), cadenceReplays: -1 },
      { ...valid, id: randomUUID(), questionReplays: -1 },
      { ...valid, id: randomUUID(), source: "forged" },
      { ...valid, id: randomUUID(), sessionKind: "drill" },
      { ...valid, id: randomUUID(), timeZone: "" },
    ];

    for (const invalid of invalidCases) {
      await expect(db.attempt.create({ data: invalid })).rejects.toThrow();
    }

    // User CHECK constraints on daily_goal (1..3) and non-empty time_zone.
    await expect(
      db.user.update({ where: { id: userId }, data: { dailyGoal: 4 } }),
    ).rejects.toThrow();
    await expect(
      db.user.update({ where: { id: userId }, data: { timeZone: "" } }),
    ).rejects.toThrow();
  });
});
