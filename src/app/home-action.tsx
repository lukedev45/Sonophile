"use client";

import Link from "next/link";
import { useLearningSummary } from "./learning-summary";
import { levelEntry, levelTitle } from "./practice/level-list";

/**
 * Landing page call-to-action: shows a Continue card to returning visitors who
 * have at least one attempt, while brand-new visitors see the original "Start
 * practising" button.
 */
export function HomeAction() {
  const { summary } = useLearningSummary();

  if (summary === null || summary.totalAttempts === 0) {
    return (
      <Link
        href="/practice"
        className="mt-8 inline-flex min-h-11 items-center justify-center rounded-lg bg-accent px-6 py-3 text-lg font-medium text-accent-ink hover:bg-accent-hover"
      >
        Start practising
      </Link>
    );
  }

  const continueEntry = levelEntry(summary.continueLevelId);
  const targetHref =
    continueEntry !== undefined
      ? `/practice/${continueEntry.level.id}`
      : "/practice";
  const streakLabel =
    summary.currentStreak === 1 ? "1 day" : `${summary.currentStreak} days`;

  return (
    <section
      aria-label="Continue practising"
      className="mt-8 grid gap-4 rounded-xl border-2 border-accent bg-surface p-5"
    >
      <div>
        <p className="text-xs font-medium tracking-wide text-ink-muted uppercase">
          Welcome back
        </p>
        {continueEntry !== undefined && (
          <p className="mt-1 text-xl font-semibold text-ink">
            {levelTitle(continueEntry)}
          </p>
        )}
        <p className="mt-1 text-sm text-ink-muted">
          Streak: {streakLabel} · {summary.totalXp} XP ·{" "}
          {summary.dailyGoal.sessionsToday} of {summary.dailyGoal.target}{" "}
          {summary.dailyGoal.target === 1 ? "session" : "sessions"} today
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <Link
          href={targetHref}
          className="inline-flex min-h-11 items-center justify-center rounded-lg bg-accent px-6 py-2.5 text-base font-medium text-accent-ink hover:bg-accent-hover"
        >
          Continue
        </Link>
        <Link
          href="/practice"
          className="inline-flex min-h-11 items-center justify-center rounded-lg border border-border-strong bg-surface px-5 py-2.5 text-base font-medium text-ink hover:bg-surface-subtle"
        >
          See path
        </Link>
        <Link
          href="/stats"
          className="inline-flex min-h-11 items-center justify-center rounded-lg border border-border-strong bg-surface px-5 py-2.5 text-base font-medium text-ink hover:bg-surface-subtle"
        >
          Stats
        </Link>
      </div>
    </section>
  );
}
