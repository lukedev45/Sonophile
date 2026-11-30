import type { InstrumentId } from "@/audio";
import type { QuestionResult } from "@/exercises";
import { elementAt, formatKey, type MelodyNote } from "@/theory";
import type { MelodyAttempt } from "./schema";

/**
 * The attempt to store for a finished dictation question: what the engine's
 * record effect carries, plus the non-deterministic context supplied by the
 * UI (attempt id, session id, instrument and time).
 */
export function dictationAttempt(
  result: QuestionResult<MelodyNote, string>,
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
): MelodyAttempt {
  const { question } = result;
  return {
    id,
    sessionId,
    exercise: "melody",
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
      asked: {
        degree: mark.asked,
        // Marking ignores octave; the stored item still says which was asked.
        scalePosition: elementAt(question.items, position).position,
      },
      given: mark.given,
      correct: mark.correct,
    })),
  };
}
