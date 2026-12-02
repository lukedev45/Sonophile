import { describe, expect, it } from "vitest";
import { SESSION_LENGTH } from "@/exercises";
import {
  computeLevelProgress,
  type ProgressAttempt,
  progressResponseSchema,
} from "./level-progress";

function makeAttempt(
  overrides: Partial<ProgressAttempt> & {
    items: readonly { correct: boolean }[];
  },
): ProgressAttempt {
  return {
    levelId: "melody-major-1",
    sessionId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    answeredAt: "2026-12-01T10:00:00.000Z",
    ...overrides,
  };
}

function makeSession(
  levelId: string,
  sessionId: string,
  count: number,
  correctPerAttempt: (index: number) => boolean[],
  startMinute = 0,
): ProgressAttempt[] {
  return Array.from({ length: count }, (_, index) =>
    makeAttempt({
      levelId,
      sessionId,
      answeredAt: new Date(
        Date.UTC(2026, 11, 1, 10, startMinute + index, 0),
      ).toISOString(),
      items: correctPerAttempt(index).map((correct) => ({ correct })),
    }),
  );
}

describe("computeLevelProgress", () => {
  it("returns an empty record for no attempts", () => {
    expect(computeLevelProgress([])).toEqual({});
  });

  it("counts questions and latest timestamp without counting incomplete or null-session attempts as finished sessions", () => {
    const partialSession = makeSession(
      "melody-major-1",
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      SESSION_LENGTH - 1,
      () => [true],
      0,
    );
    const migratedV1 = makeAttempt({
      levelId: "melody-major-1",
      sessionId: null,
      answeredAt: "2026-12-02T09:00:00.000Z",
      items: [{ correct: true }],
    });

    const result = computeLevelProgress([migratedV1, ...partialSession]);
    expect(result).toEqual({
      "melody-major-1": {
        questionsAnswered: SESSION_LENGTH,
        sessionsFinished: 0,
        bestSessionScore: null,
        lastPractisedAt: "2026-12-02T09:00:00.000Z",
      },
    });
  });

  it("computes finished sessions, best rounded percentage score and latest timestamp across multiple levels", () => {
    // Session 1 on melody-major-4: 10 questions x 2 items = 20 items, 15 right = 75%
    const session1 = makeSession(
      "melody-major-4",
      "11111111-1111-4111-8111-111111111111",
      SESSION_LENGTH,
      (index) => (index < 5 ? [true, true] : [true, false]),
      0,
    );
    // Session 2 on melody-major-4: 10 questions x 3 items = 30 items, 26 right = 86.666... -> 87%
    const session2 = makeSession(
      "melody-major-4",
      "22222222-2222-4222-8222-222222222222",
      SESSION_LENGTH,
      (index) => (index < 6 ? [true, true, true] : [true, true, false]),
      20,
    );
    // Session 3 on harmony-major-1: 10 questions x 1 item, 5/10 = 50% (tests half-up rounding via 1/2? Let's do 3 items: 1/8? 3/8=37.5 -> 38%)
    const session3 = makeSession(
      "harmony-major-1",
      "33333333-3333-4333-8333-333333333333",
      SESSION_LENGTH,
      (index) => (index < 5 ? [true] : [false]),
      40,
    );

    // Deliberately pass out of chronological order.
    const progress = computeLevelProgress([
      ...session2,
      ...session3,
      ...session1,
    ]);

    expect(progress).toEqual({
      "melody-major-4": {
        questionsAnswered: 20,
        sessionsFinished: 2,
        bestSessionScore: 87,
        lastPractisedAt: "2026-12-01T10:29:00.000Z",
      },
      "harmony-major-1": {
        questionsAnswered: 10,
        sessionsFinished: 1,
        bestSessionScore: 50,
        lastPractisedAt: "2026-12-01T10:49:00.000Z",
      },
    });

    // Also validates cleanly through the shared API response schema.
    expect(progressResponseSchema.parse({ levels: progress })).toEqual({
      levels: progress,
    });
  });

  it("handles a degenerate finished session with zero items as score 0", () => {
    const emptyItemsSession = makeSession(
      "retired-level",
      "44444444-4444-4444-8444-444444444444",
      SESSION_LENGTH,
      () => [],
      0,
    );
    expect(computeLevelProgress(emptyItemsSession)).toEqual({
      "retired-level": {
        questionsAnswered: 10,
        sessionsFinished: 1,
        bestSessionScore: 0,
        lastPractisedAt: "2026-12-01T10:09:00.000Z",
      },
    });
  });

  it("keeps the best score when a later session scores lower than an earlier one", () => {
    const high = makeSession(
      "melody-major-1",
      "55555555-5555-4555-8555-555555555555",
      SESSION_LENGTH,
      () => [true],
      0,
    );
    const low = makeSession(
      "melody-major-1",
      "66666666-6666-4666-8666-666666666666",
      SESSION_LENGTH,
      () => [false],
      20,
    );
    const progress = computeLevelProgress([...high, ...low]);
    expect(progress["melody-major-1"]?.bestSessionScore).toBe(100);
    expect(progress["melody-major-1"]?.sessionsFinished).toBe(2);
  });
});
