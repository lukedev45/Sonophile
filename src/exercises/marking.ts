import { elementAt } from "@/theory";
import type { Question } from "./question";

/** One item's answer, marked against the one expected. */
export type Mark<A extends string> = Readonly<{
  asked: A;
  given: A;
  correct: boolean;
}>;

/** A question once every item has an answer. */
export type QuestionResult<Item, A extends string> = Readonly<{
  /** The question's place in its session, from 0. */
  index: number;
  question: Question<Item, A>;
  marks: readonly Mark<A>[];
  fullyCorrect: boolean;
  /**
   * From the end of the question's first hearing to its last answer, in
   * whole milliseconds. Replays in between count.
   */
  responseTimeMs: number;
  cadenceReplays: number;
  questionReplays: number;
}>;

/**
 * Marks each given answer against the one asked, in order. Answers are plain
 * text compared exactly, so marking needs no knowledge of what they mean. A
 * dictation answer is a degree with no octave, which is why a note is right
 * whichever octave it was played in.
 */
export function markAnswers<A extends string>(
  asked: readonly A[],
  given: readonly A[],
): Mark<A>[] {
  if (given.length !== asked.length) {
    throw new RangeError(
      `${asked.length} items need ${asked.length} answers, not ${given.length}`,
    );
  }
  return asked.map((expected, index) => {
    const answer = elementAt(given, index);
    return { asked: expected, given: answer, correct: answer === expected };
  });
}
