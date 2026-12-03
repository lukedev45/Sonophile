import Link from "next/link";
import type { SessionSummary } from "@/exercises";
import type { ExerciseCopy } from "./exercise-definition";
import { formatAnswer } from "./format-answer";
import { primaryButton, secondaryButton } from "./styles";

type Props = Readonly<{
  summary: SessionSummary<string>;
  copy: ExerciseCopy;
  /** The level after this one, when unlocked; none after the last level or while locked. */
  nextLevelId: string | undefined;
  /** Shown when a next level exists but is still locked. */
  lockedNextHint?: string;
  onAgain: () => void;
}>;

/** The end of a session: how it went, and where to go next. */
export function SummaryScreen({
  summary,
  copy,
  nextLevelId,
  lockedNextHint,
  onAgain,
}: Props) {
  return (
    <section>
      <h2 className="text-lg font-semibold">Session complete</h2>

      <dl className="mt-4 grid grid-cols-2 gap-2">
        <div className="rounded-lg border border-gray-300 p-4">
          <dt className="text-sm text-gray-600">Questions fully right</dt>
          <dd className="mt-1 text-2xl font-semibold">
            {summary.fullyCorrect} of {summary.questions}
          </dd>
        </div>
        <div className="rounded-lg border border-gray-300 p-4">
          <dt className="text-sm text-gray-600">{copy.itemsLabel} right</dt>
          <dd className="mt-1 text-2xl font-semibold">
            {summary.percentCorrect}%
          </dd>
          <dd className="text-sm text-gray-600">
            {summary.itemsCorrect} of {summary.itemsTotal}
          </dd>
        </div>
      </dl>

      <h3 className="mt-6 font-semibold">Mix-ups</h3>
      {summary.confusions.length === 0 ? (
        <p className="mt-1 text-gray-700">
          None: every {copy.itemSingular} was right.
        </p>
      ) : (
        <ul className="mt-2 grid gap-1">
          {summary.confusions.map((confusion) => (
            <li
              key={`${confusion.asked}→${confusion.given}`}
              className="flex justify-between rounded-lg bg-gray-50 px-3 py-2"
            >
              <span>
                Asked {formatAnswer(confusion.asked)}, answered{" "}
                {formatAnswer(confusion.given)}
              </span>
              <span className="text-gray-600">
                {confusion.count === 1 ? "once" : `${confusion.count} times`}
              </span>
            </li>
          ))}
        </ul>
      )}

      {lockedNextHint !== undefined && (
        <p className="mt-6 rounded-lg border border-dashed border-gray-300 bg-gray-50 px-3 py-2 text-sm text-gray-700">
          {lockedNextHint}
        </p>
      )}

      <div className="mt-8 grid gap-2">
        <button type="button" className={primaryButton} onClick={onAgain}>
          Again
        </button>
        {nextLevelId !== undefined && (
          <Link href={`/practice/${nextLevelId}`} className={secondaryButton}>
            Next level
          </Link>
        )}
        <Link href="/practice" className={secondaryButton}>
          Pick level
        </Link>
      </div>
    </section>
  );
}
