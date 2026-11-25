import type { QuestionResult } from "@/exercises";
import { elementAt, formatKey, type MelodyNote } from "@/theory";
import type { Attempt } from "./schema";

/**
 * The attempt to store for a finished dictation question: what the engine's
 * record effect carries, plus the two things the engine leaves out because
 * they are not deterministic, an id and the time it was answered. The engine's
 * question replays are the brief's phrase replays.
 */
export function dictationAttempt(
  result: QuestionResult<MelodyNote, string>,
  { id, answeredAt }: Readonly<{ id: string; answeredAt: Date }>,
): Attempt {
  const { question } = result;
  return {
    id,
    levelId: question.levelId,
    seed: question.seed,
    generatorVersion: question.generatorVersion,
    key: formatKey(question.key),
    fullyCorrect: result.fullyCorrect,
    responseTimeMs: result.responseTimeMs,
    cadenceReplays: result.cadenceReplays,
    phraseReplays: result.questionReplays,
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
