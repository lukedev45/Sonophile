import type { Attempt } from "./schema";

/**
 * A hand-worked attempt: a three-note question in D major, F#4 E4 D4
 * (degrees 3 2 1, scale positions 2 1 0), answered 3 3 1, so the middle note
 * is wrong. Each call returns a fresh copy, with `id` changed if given.
 */
export function exampleAttempt(
  id = "0b6f6c2e-3f51-4c2a-9d3e-6a1c2b7e4f10",
): Attempt {
  return {
    id,
    levelId: "melody-major-5",
    seed: 123456,
    generatorVersion: 1,
    key: "D major",
    fullyCorrect: false,
    responseTimeMs: 4210,
    cadenceReplays: 1,
    phraseReplays: 2,
    answeredAt: "2026-11-25T09:30:00.000Z",
    items: [
      {
        position: 0,
        asked: { degree: "3", scalePosition: 2 },
        given: "3",
        correct: true,
      },
      {
        position: 1,
        asked: { degree: "2", scalePosition: 1 },
        given: "3",
        correct: false,
      },
      {
        position: 2,
        asked: { degree: "1", scalePosition: 0 },
        given: "1",
        correct: true,
      },
    ],
  };
}

/** The ids of a few distinct attempts, as made by newAttemptId. */
export const ATTEMPT_IDS = [
  "11111111-1111-4111-8111-111111111111",
  "22222222-2222-4222-8222-222222222222",
  "33333333-3333-4333-8333-333333333333",
  "44444444-4444-4444-8444-444444444444",
] as const;
