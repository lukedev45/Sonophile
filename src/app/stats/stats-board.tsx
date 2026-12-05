"use client";

import Link from "next/link";
import { useState } from "react";
import { SKILLS } from "@/exercises";
import {
  ACCURACY_WINDOW_DAYS,
  MIXUP_WINDOW_ITEMS,
  WEEKLY_STRIP_WEEKS,
  type LevelStatus,
  type WeeklyAccuracyBucket,
} from "@/learning";
import { useLearningSummary } from "../learning-summary";
import { primaryButton } from "../practice/styles";
import {
  formatAccuracyPercent,
  formatMixUpLine,
  formatQuestionCount,
  formatReviewUnlockHint,
  formatShortLocalDate,
  formatWeekBarLabel,
  formatWeekRange,
  type StatsWindow,
} from "./format-stats";

function statusLabel(status: LevelStatus): string {
  switch (status) {
    case "passed":
      return "Passed";
    case "open":
      return "Open";
    case "locked":
      return "Locked";
  }
}

function WeeklyAccuracyStrip({
  buckets,
}: Readonly<{ buckets: readonly WeeklyAccuracyBucket[] }>) {
  return (
    <section
      aria-labelledby="weekly-accuracy-heading"
      className="rounded-xl border border-gray-300 bg-white p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="weekly-accuracy-heading" className="text-lg font-semibold">
          Last {WEEKLY_STRIP_WEEKS} weeks
        </h2>
        <p className="text-xs text-gray-600">
          Rolling 7-day accuracy across all skills, ending today
        </p>
      </div>

      <ol
        data-testid="weekly-accuracy-strip"
        className="mt-4 grid grid-cols-4 gap-3 sm:grid-cols-8"
      >
        {buckets.map((bucket) => {
          const hasData = bucket.percent !== null && bucket.itemsTotal > 0;
          const barHeight =
            bucket.percent === null
              ? 0
              : bucket.percent === 0
                ? 4
                : bucket.percent;

          return (
            <li
              key={bucket.endDate}
              aria-label={formatWeekBarLabel(bucket)}
              title={formatWeekBarLabel(bucket)}
              className="flex flex-col items-center gap-1.5"
            >
              <span className="text-xs font-medium text-gray-800">
                {bucket.percent === null ? "—" : `${bucket.percent}%`}
              </span>
              <div
                aria-hidden="true"
                className={
                  hasData
                    ? "flex h-28 w-full items-end overflow-hidden rounded-md border border-gray-300 bg-gray-100 p-0.5"
                    : "flex h-28 w-full items-end overflow-hidden rounded-md border border-dashed border-gray-300 bg-gray-50 p-0.5"
                }
              >
                {hasData && (
                  <div
                    className="w-full rounded-xs bg-gray-900 transition-[height] motion-reduce:transition-none"
                    style={{ height: `${barHeight}%` }}
                  />
                )}
              </div>
              <span className="text-[11px] text-gray-600">
                {formatShortLocalDate(bucket.endDate)}
              </span>
              <span className="sr-only">{formatWeekRange(bucket)}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/**
 * Interactive stats dashboard for `/stats`. Reads the unified Phase 5
 * `LearningSummary` so guests and signed-in users see identical calculations,
 * with a toggle between last 30 days and all time.
 */
export function StatsBoard() {
  const { status, mode, summary, pendingUploadCount, refresh } =
    useLearningSummary();
  const [windowChoice, setWindowChoice] = useState<StatsWindow>("30d");

  if (status === "loading" && summary === null) {
    return (
      <p className="mt-6 text-sm text-gray-600" role="status">
        Loading your stats…
      </p>
    );
  }

  if (status === "error" && summary === null) {
    return (
      <section className="mt-6 rounded-xl border border-gray-300 bg-white p-6">
        <h2 className="text-lg font-semibold text-gray-900">
          Could not load your stats
        </h2>
        <p className="mt-1 text-sm text-gray-600">
          Check your connection and try again.
        </p>
        <button
          type="button"
          onClick={() => void refresh()}
          className={`${primaryButton} mt-4`}
        >
          Try again
        </button>
      </section>
    );
  }

  if (summary === null || summary.totalAttempts === 0) {
    return (
      <section
        data-testid="stats-empty"
        className="mt-6 rounded-xl border border-gray-300 bg-white p-6"
      >
        <h2 className="text-lg font-semibold text-gray-900">No stats yet</h2>
        <p className="mt-2 max-w-prose text-sm text-gray-600">
          Your accuracy over the last {ACCURACY_WINDOW_DAYS} days, weekly
          progress and most common mix-ups will appear here after you answer
          your first questions.
        </p>
        <Link href="/practice" className={`${primaryButton} mt-5`}>
          Start practising
        </Link>
      </section>
    );
  }

  const totalQuestionsInWindow = SKILLS.reduce((sum, skill) => {
    const skillSummary = summary.skills[skill.id];
    if (skillSummary === undefined) return sum;
    return (
      sum +
      (windowChoice === "30d"
        ? skillSummary.questionsAnswered30d
        : skillSummary.questionsAnsweredAllTime)
    );
  }, 0);

  return (
    <div className="mt-6 grid gap-6">
      {mode === "account" && pendingUploadCount > 0 && (
        <p
          role="status"
          className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
        >
          {pendingUploadCount} unsent{" "}
          {pendingUploadCount === 1 ? "question" : "questions"} waiting to sync
          when back online.
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Accuracy time window"
          className="inline-flex rounded-lg border border-gray-300 bg-gray-50 p-1"
        >
          <button
            type="button"
            aria-pressed={windowChoice === "30d"}
            onClick={() => setWindowChoice("30d")}
            className={
              windowChoice === "30d"
                ? "min-h-9 rounded-md bg-black px-3 py-1.5 text-sm font-medium text-white"
                : "min-h-9 rounded-md px-3 py-1.5 text-sm font-medium text-gray-700 hover:text-black"
            }
          >
            Last {ACCURACY_WINDOW_DAYS} days
          </button>
          <button
            type="button"
            aria-pressed={windowChoice === "all"}
            onClick={() => setWindowChoice("all")}
            className={
              windowChoice === "all"
                ? "min-h-9 rounded-md bg-black px-3 py-1.5 text-sm font-medium text-white"
                : "min-h-9 rounded-md px-3 py-1.5 text-sm font-medium text-gray-700 hover:text-black"
            }
          >
            All time
          </button>
        </div>

        <p className="text-sm text-gray-600">
          Showing{" "}
          {windowChoice === "30d"
            ? `last ${ACCURACY_WINDOW_DAYS} days`
            : "all time"}
          : {formatQuestionCount(totalQuestionsInWindow)}
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-gray-300 bg-white p-4">
          <dt className="text-xs font-medium text-gray-600">Total XP</dt>
          <dd className="mt-1 text-2xl font-semibold text-gray-900">
            {summary.totalXp} XP
          </dd>
        </div>
        <div className="rounded-xl border border-gray-300 bg-white p-4">
          <dt className="text-xs font-medium text-gray-600">Current streak</dt>
          <dd className="mt-1 text-2xl font-semibold text-gray-900">
            {summary.currentStreak}{" "}
            {summary.currentStreak === 1 ? "day" : "days"}
          </dd>
        </div>
        <div className="rounded-xl border border-gray-300 bg-white p-4">
          <dt className="text-xs font-medium text-gray-600">Longest streak</dt>
          <dd className="mt-1 text-2xl font-semibold text-gray-900">
            {summary.longestStreak}{" "}
            {summary.longestStreak === 1 ? "day" : "days"}
          </dd>
        </div>
        <div className="rounded-xl border border-gray-300 bg-white p-4">
          <dt className="text-xs font-medium text-gray-600">
            Questions ({windowChoice === "30d" ? "30d" : "all time"})
          </dt>
          <dd className="mt-1 text-2xl font-semibold text-gray-900">
            {totalQuestionsInWindow}
          </dd>
        </div>
      </dl>

      <WeeklyAccuracyStrip buckets={summary.weeklyAccuracy} />

      <div className="grid gap-6">
        {SKILLS.map((skill) => {
          const skillSummary = summary.skills[skill.id];
          if (skillSummary === undefined) return null;

          const activeAccuracy =
            windowChoice === "30d"
              ? skillSummary.accuracy30d
              : skillSummary.accuracyAllTime;
          const secondaryAccuracy =
            windowChoice === "30d"
              ? skillSummary.accuracyAllTime
              : skillSummary.accuracy30d;
          const activeQuestions =
            windowChoice === "30d"
              ? skillSummary.questionsAnswered30d
              : skillSummary.questionsAnsweredAllTime;

          return (
            <section
              key={skill.id}
              aria-labelledby={`stats-skill-${skill.id}`}
              className="rounded-xl border border-gray-300 bg-white p-5"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-gray-200 pb-4">
                <div>
                  <h2
                    id={`stats-skill-${skill.id}`}
                    className="text-xl font-semibold text-gray-900"
                  >
                    {skill.name}
                  </h2>
                  <p className="mt-1 text-sm text-gray-600">
                    {formatQuestionCount(activeQuestions)} answered ·{" "}
                    {skillSummary.passedCount} of {skillSummary.totalLevels}{" "}
                    levels passed
                  </p>
                </div>

                <div className="text-right">
                  <p className="text-2xl font-bold text-gray-900">
                    {formatAccuracyPercent(activeAccuracy)}
                  </p>
                  <p className="text-xs text-gray-600">
                    {activeAccuracy.itemsTotal > 0
                      ? `${activeAccuracy.itemsCorrect} of ${activeAccuracy.itemsTotal} items`
                      : "No items in window"}
                    {secondaryAccuracy.percent !== null
                      ? ` · ${windowChoice === "30d" ? "All time" : `${ACCURACY_WINDOW_DAYS}d`}: ${secondaryAccuracy.percent}%`
                      : ""}
                  </p>
                </div>
              </div>

              <div className="mt-4 grid gap-6 lg:grid-cols-2">
                <div>
                  <h3 className="text-sm font-semibold text-gray-900">
                    Accuracy by level
                  </h3>
                  <ol className="mt-2 grid gap-2">
                    {skill.levels.map((level, index) => {
                      const levelSummary = summary.levels[level.id];
                      const accuracy =
                        levelSummary === undefined
                          ? { itemsCorrect: 0, itemsTotal: 0, percent: null }
                          : windowChoice === "30d"
                            ? levelSummary.accuracy30d
                            : levelSummary.accuracyAllTime;
                      const questions =
                        levelSummary === undefined
                          ? 0
                          : windowChoice === "30d"
                            ? levelSummary.questionsAnswered30d
                            : levelSummary.questionsAnswered;
                      const levelStatus: LevelStatus =
                        levelSummary?.status ??
                        (index === 0 ? "open" : "locked");

                      return (
                        <li
                          key={level.id}
                          className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm"
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="font-medium text-gray-900">
                              Level {index + 1} · {level.name}
                            </span>
                            <span className="shrink-0 font-semibold text-gray-900">
                              {formatAccuracyPercent(accuracy)}
                            </span>
                          </div>
                          <div className="mt-1 flex items-center justify-between gap-2 text-xs text-gray-600">
                            <span>
                              {statusLabel(levelStatus)} ·{" "}
                              {formatQuestionCount(questions)}
                            </span>
                            {accuracy.itemsTotal > 0 && (
                              <span>
                                {accuracy.itemsCorrect}/{accuracy.itemsTotal}{" "}
                                items
                              </span>
                            )}
                          </div>
                          {accuracy.percent !== null && (
                            <div
                              aria-hidden="true"
                              className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-gray-200"
                            >
                              <div
                                className="h-full rounded-full bg-gray-900"
                                style={{ width: `${accuracy.percent}%` }}
                              />
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                </div>

                <div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-sm font-semibold text-gray-900">
                      Most common mix-ups
                    </h3>
                    <span className="text-xs text-gray-600">
                      Last {MIXUP_WINDOW_ITEMS} items
                    </span>
                  </div>

                  {skillSummary.topMixUps.length === 0 ? (
                    <p className="mt-2 text-sm text-gray-600">
                      {skillSummary.itemsAnsweredAllTime === 0
                        ? "No items answered in this skill yet."
                        : "No mix-ups recorded in this skill."}
                    </p>
                  ) : (
                    <ul className="mt-2 grid gap-1.5 text-sm">
                      {skillSummary.topMixUps.map((confusion) => (
                        <li
                          key={`${confusion.asked}→${confusion.given}`}
                          className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-gray-900"
                        >
                          {formatMixUpLine(confusion)}
                        </li>
                      ))}
                    </ul>
                  )}

                  {skillSummary.reviewAvailable ? (
                    <div className="mt-4">
                      <Link
                        href={`/practice/review/${skill.id}`}
                        aria-label={`Review these (${skill.name})`}
                        className="inline-flex min-h-10 items-center justify-center rounded-lg bg-black px-4 py-2 text-sm font-medium text-white hover:bg-gray-800"
                      >
                        Review these
                      </Link>
                    </div>
                  ) : (
                    <p className="mt-3 text-xs text-gray-600">
                      {formatReviewUnlockHint(
                        skillSummary.itemsAnsweredAllTime,
                      )}
                    </p>
                  )}
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
