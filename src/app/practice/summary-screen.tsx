import Link from "next/link";
import { useEffect, useRef } from "react";
import type { SessionSummary } from "@/exercises";
import type { SessionOutcome } from "@/learning";
import type { ExerciseCopy } from "./exercise-definition";
import { formatAnswer } from "./format-answer";
import { primaryButton, secondaryButton } from "./styles";

type Props = Readonly<{
  summary: SessionSummary<string>;
  copy: ExerciseCopy;
  /** Phase 5 XP breakdown, daily goal and once-per-day streak flag. */
  outcome?: SessionOutcome;
  /** True when signed in offline and attempts are still waiting to sync. */
  waitingToSync?: boolean;
  /** The level after this one, when unlocked; none after the last level or while locked. */
  nextLevelId: string | undefined;
  /** Shown when a next level exists but is still locked. */
  lockedNextHint?: string;
  /** Label on the restart button (defaults to "Again"). */
  againLabel?: string;
  /** Label on the link back to `/practice` (defaults to "Pick level"). */
  backLabel?: string;
  onAgain: () => void;
}>;

/** The end of a session: how it went, XP/goal/streak, and where to go next. */
export function SummaryScreen({
  summary,
  copy,
  outcome,
  waitingToSync = false,
  nextLevelId,
  lockedNextHint,
  againLabel = "Again",
  backLabel = "Pick level",
  onAgain,
}: Props) {
  const headingRef = useRef<HTMLHeadingElement | null>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <section>
      <h2
        ref={headingRef}
        tabIndex={-1}
        className="text-lg font-semibold focus:outline-none"
      >
        Session complete
      </h2>
      <p className="sr-only" role="status">
        Session complete: {summary.fullyCorrect} of {summary.questions}{" "}
        questions fully right, {summary.percentCorrect} percent.
      </p>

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

      {outcome !== undefined && (
        <section
          aria-label="Session XP and daily goal"
          className="mt-4 grid gap-2 rounded-lg border border-gray-300 bg-gray-50 p-4 text-sm"
        >
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-semibold text-gray-900">XP earned</span>
            <span
              data-testid="session-xp-total"
              className="text-lg font-bold text-gray-900"
            >
              +{outcome.totalXp} XP
            </span>
          </div>
          <p className="text-xs text-gray-700">
            {outcome.itemXp} for {copy.itemsLabel.toLowerCase()} right
            {outcome.sessionXp > 0
              ? ` + ${outcome.sessionXp} finished session`
              : ""}
            {outcome.firstPassXp > 0
              ? ` + ${outcome.firstPassXp} first pass`
              : ""}
          </p>
          <p data-testid="session-daily-goal" className="text-gray-800">
            {outcome.dailyGoal.sessionsToday} of {outcome.dailyGoal.target}{" "}
            {outcome.dailyGoal.target === 1 ? "session" : "sessions"} today
            {outcome.dailyGoal.met ? " · Goal reached" : ""}
          </p>
          {outcome.countedStreakDay && (
            <p
              data-testid="session-streak-message"
              className="font-semibold text-gray-900"
            >
              Streak: {outcome.currentStreak}{" "}
              {outcome.currentStreak === 1 ? "day" : "days"}
            </p>
          )}
        </section>
      )}

      {waitingToSync && (
        <p
          role="status"
          className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
        >
          Waiting to sync — your XP and streak will update when back online.
        </p>
      )}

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
          {againLabel}
        </button>
        {nextLevelId !== undefined && (
          <Link href={`/practice/${nextLevelId}`} className={secondaryButton}>
            Next level
          </Link>
        )}
        <Link href="/practice" className={secondaryButton}>
          {backLabel}
        </Link>
      </div>
    </section>
  );
}
