import type { SessionKind } from "@/learning";
import type { HarmonyAttempt, MelodyAttempt } from "./schema";

/** The ids of a few distinct sessions, as made by newSessionId. */
export const SESSION_IDS = [
  "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
] as const;

/** The ids of a few distinct attempts, as made by newAttemptId. */
export const ATTEMPT_IDS = [
  "11111111-1111-4111-8111-111111111111",
  "22222222-2222-4222-8222-222222222222",
  "33333333-3333-4333-8333-333333333333",
  "44444444-4444-4444-8444-444444444444",
] as const;

/**
 * A hand-worked melody attempt at version 4: a three-note question in D major,
 * F#4 E4 D4 (degrees 3 2 1, scale positions 2 1 0), answered 3 3 1, so the
 * middle note is wrong. Each call returns a fresh copy.
 */
export function exampleAttempt(
  id = "0b6f6c2e-3f51-4c2a-9d3e-6a1c2b7e4f10",
  sessionId: string | null = SESSION_IDS[0],
  options: Readonly<{
    sessionKind?: SessionKind;
    timeZone?: string | null;
  }> = {},
): MelodyAttempt {
  return {
    id,
    sessionId,
    sessionKind: options.sessionKind ?? "level",
    exercise: "melody",
    levelId: "melody-major-5",
    seed: 123456,
    generatorVersion: 1,
    key: "D major",
    instrument: "piano",
    fullyCorrect: false,
    responseTimeMs: 4210,
    cadenceReplays: 1,
    questionReplays: 2,
    answeredAt: "2026-11-25T09:30:00.000Z",
    timeZone:
      options.timeZone === undefined ? "Europe/London" : options.timeZone,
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

/**
 * A hand-worked harmony attempt at version 4: a three-chord progression in
 * G major (I IV V), answered I V V, so the middle chord is wrong.
 */
export function exampleHarmonyAttempt(
  id = "5c8e9a1b-4d2f-4e3a-8b7c-1d2e3f4a5b6c",
  sessionId: string | null = SESSION_IDS[1],
  options: Readonly<{
    sessionKind?: SessionKind;
    timeZone?: string | null;
  }> = {},
): HarmonyAttempt {
  return {
    id,
    sessionId,
    sessionKind: options.sessionKind ?? "level",
    exercise: "harmony",
    levelId: "harmony-major-5",
    seed: 7890,
    generatorVersion: 1,
    key: "G major",
    instrument: "piano",
    fullyCorrect: false,
    responseTimeMs: 5340,
    cadenceReplays: 0,
    questionReplays: 1,
    answeredAt: "2026-11-30T14:15:00.000Z",
    timeZone:
      options.timeZone === undefined ? "Europe/London" : options.timeZone,
    items: [
      {
        position: 0,
        asked: { numeral: "I" },
        given: "I",
        correct: true,
      },
      {
        position: 1,
        asked: { numeral: "IV" },
        given: "V",
        correct: false,
      },
      {
        position: 2,
        asked: { numeral: "V" },
        given: "V",
        correct: true,
      },
    ],
  };
}

/** Phase 3–4 (schema v2/v3) melody attempt, before `sessionKind` and `timeZone`. */
export function exampleV23Attempt(
  id = "0b6f6c2e-3f51-4c2a-9d3e-6a1c2b7e4f10",
  sessionId: string | null = SESSION_IDS[0],
): Record<string, unknown> {
  const {
    sessionKind: _sk,
    timeZone: _tz,
    ...rest
  } = exampleAttempt(id, sessionId);
  void _sk;
  void _tz;
  return rest;
}

/** Phase 3–4 (schema v2/v3) harmony attempt, before `sessionKind` and `timeZone`. */
export function exampleV23HarmonyAttempt(
  id = "5c8e9a1b-4d2f-4e3a-8b7c-1d2e3f4a5b6c",
  sessionId: string | null = SESSION_IDS[1],
): Record<string, unknown> {
  const {
    sessionKind: _sk,
    timeZone: _tz,
    ...rest
  } = exampleHarmonyAttempt(id, sessionId);
  void _sk;
  void _tz;
  return rest;
}

/**
 * The same melody attempt as stored by Phase 2 (schema version 1): no
 * `exercise`, `sessionId`, `sessionKind`, `instrument` or `timeZone`, and
 * `phraseReplays` instead of `questionReplays`.
 */
export function exampleV1Attempt(
  id = "0b6f6c2e-3f51-4c2a-9d3e-6a1c2b7e4f10",
): Record<string, unknown> {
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
