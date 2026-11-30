import type { InstrumentId } from "@/audio";
import type { QuestionResult } from "@/exercises";
import { type Chord, formatKey } from "@/theory";
import type { HarmonyAttempt } from "./schema";

/**
 * The attempt to store for a finished harmony question: what the engine's
 * record effect carries, plus the non-deterministic context supplied by the
 * UI (attempt id, session id, instrument and time).
 */
export function harmonyAttempt(
  result: QuestionResult<Chord, string>,
  {
    id,
    sessionId,
    instrument,
    answeredAt,
  }: Readonly<{
    id: string;
    sessionId: string;
    instrument: InstrumentId;
    answeredAt: Date;
  }>,
): HarmonyAttempt {
  const { question } = result;
  return {
    id,
    sessionId,
    exercise: "harmony",
    levelId: question.levelId,
    seed: question.seed,
    generatorVersion: question.generatorVersion,
    key: formatKey(question.key),
    instrument,
    fullyCorrect: result.fullyCorrect,
    responseTimeMs: result.responseTimeMs,
    cadenceReplays: result.cadenceReplays,
    questionReplays: result.questionReplays,
    answeredAt: answeredAt.toISOString(),
    items: result.marks.map((mark, position) => ({
      position,
      asked: { numeral: mark.asked },
      given: mark.given,
      correct: mark.correct,
    })),
  };
}
