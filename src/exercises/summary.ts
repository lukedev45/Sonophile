import type { QuestionResult } from "./marking";

/** One kind of mistake: `asked` was answered as `given`, `count` times. */
export type Confusion<A extends string> = Readonly<{
  asked: A;
  given: A;
  count: number;
}>;

/** What the end of a session shows. */
export type SessionSummary<A extends string> = Readonly<{
  questions: number;
  /** Questions with every item right. */
  fullyCorrect: number;
  itemsCorrect: number;
  itemsTotal: number;
  /** Items right as a whole percentage, halves rounded up; 0 with no items. */
  percentCorrect: number;
  /**
   * Each pair answered wrongly, most frequent first. Ties follow the answer
   * vocabulary's order (of the item asked, then the answer given), so roman
   * numerals list as I, ii, IV rather than alphabetically.
   */
  confusions: readonly Confusion<A>[];
}>;

export function summarizeSession<A extends string>(
  results: readonly QuestionResult<unknown, A>[],
  vocabulary: readonly A[],
): SessionSummary<A> {
  const marks = results.flatMap((result) => result.marks);
  const itemsCorrect = marks.filter((mark) => mark.correct).length;

  const counts = new Map<string, Confusion<A>>();
  for (const { asked, given, correct } of marks) {
    if (correct) continue;
    // One key for the pair, whatever characters the answers contain.
    const pair = JSON.stringify([asked, given]);
    const count = (counts.get(pair)?.count ?? 0) + 1;
    counts.set(pair, { asked, given, count });
  }
  const order = (answer: A) => vocabulary.indexOf(answer);
  const confusions = [...counts.values()].sort(
    (a, b) =>
      b.count - a.count ||
      order(a.asked) - order(b.asked) ||
      order(a.given) - order(b.given),
  );

  return {
    questions: results.length,
    fullyCorrect: results.filter((result) => result.fullyCorrect).length,
    itemsCorrect,
    itemsTotal: marks.length,
    percentCorrect:
      marks.length === 0 ? 0 : Math.round((100 * itemsCorrect) / marks.length),
    confusions,
  };
}
