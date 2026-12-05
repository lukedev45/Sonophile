"use client";

import Link from "next/link";
import { SKILLS } from "@/exercises";
import { type LevelStatus, REVIEW_MIN_ITEMS } from "@/learning";
import { GuestImportBanner } from "../guest-import-banner";
import { notifySummaryChanged, useLearningSummary } from "../learning-summary";
import { formatLevelProgress } from "./format-progress";
import { itemCount, levelEntry, levelTitle } from "./level-list";
import { primaryButton } from "./styles";

function StatusBadge({
  status,
  isContinue,
}: Readonly<{ status: LevelStatus; isContinue: boolean }>) {
  switch (status) {
    case "passed":
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-gray-900 bg-gray-900 px-2 py-0.5 text-xs font-medium text-white">
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            className="size-3.5 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
          >
            <path d="M3 8.5 6.5 12 13 4.5" strokeLinecap="round" />
          </svg>
          Passed
        </span>
      );
    case "open":
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-gray-900 bg-white px-2 py-0.5 text-xs font-medium text-gray-900">
          <span
            aria-hidden="true"
            className="size-2 rounded-full bg-gray-900"
          />
          {isContinue ? "Up next" : "Open"}
        </span>
      );
    case "locked":
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-gray-400 bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            className="size-3.5 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
          >
            <rect x="3.5" y="7.5" width="9" height="6" rx="1.2" />
            <path d="M5.5 7.5V5.5a2.5 2.5 0 0 1 5 0v2" />
          </svg>
          Locked
        </span>
      );
  }
}

function cardClassName(status: LevelStatus, isContinue: boolean): string {
  switch (status) {
    case "passed":
      return "flex min-h-11 flex-col gap-1.5 rounded-lg border-2 border-gray-900 bg-gray-50 px-4 py-3 hover:bg-gray-100";
    case "open":
      return isContinue
        ? "flex min-h-11 flex-col gap-1.5 rounded-lg border-2 border-black bg-white px-4 py-3 shadow-xs hover:bg-gray-50"
        : "flex min-h-11 flex-col gap-1.5 rounded-lg border border-gray-400 bg-white px-4 py-3 hover:bg-gray-50";
    case "locked":
      return "flex min-h-11 flex-col gap-1.5 rounded-lg border border-dashed border-gray-300 bg-gray-50/70 px-4 py-3 text-gray-500 hover:bg-gray-100/70";
  }
}

/**
 * Renders the Phase 5 practice path on `/practice`: a Continue bar opening the
 * summary's target level, and each skill as a column of locked, open or passed
 * levels with non-colour indicators.
 */
export function PracticeBoard() {
  const { mode, summary, pendingUploadCount, refresh } = useLearningSummary();
  const isSignedIn = mode === "account";

  const continueId =
    summary?.continueLevelId || SKILLS[0]?.levels[0]?.id || "melody-major-1";
  const continueEntry = levelEntry(continueId);

  return (
    <div className="mt-6 grid gap-6">
      {isSignedIn && (
        <GuestImportBanner
          onImported={() => {
            notifySummaryChanged();
            void refresh();
          }}
        />
      )}

      {isSignedIn && pendingUploadCount > 0 && (
        <p
          role="status"
          className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
        >
          {pendingUploadCount} unsent{" "}
          {pendingUploadCount === 1 ? "question" : "questions"} waiting to sync
          when back online.
        </p>
      )}

      {continueEntry !== undefined && (
        <section
          aria-label="Continue practising"
          className="flex flex-wrap items-center justify-between gap-4 rounded-xl border-2 border-gray-900 bg-white p-4"
        >
          <div>
            <p className="text-xs font-medium tracking-wide text-gray-600 uppercase">
              {summary && summary.totalAttempts > 0 ? "Continue" : "Start here"}
            </p>
            <p className="mt-0.5 text-lg font-semibold text-gray-900">
              {levelTitle(continueEntry)}
            </p>
          </div>
          <Link
            href={`/practice/${continueEntry.level.id}`}
            className={primaryButton}
          >
            Continue
          </Link>
        </section>
      )}

      <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">
        {SKILLS.map((skill) => {
          const skillSummary = summary?.skills[skill.id];
          const passedCount = skillSummary?.passedCount ?? 0;

          return (
            <section
              key={skill.id}
              aria-labelledby={skill.id}
              className="flex flex-col"
            >
              <div className="flex items-baseline justify-between gap-2">
                <h2 id={skill.id} className="text-xl font-semibold">
                  {skill.name}
                </h2>
                <span className="shrink-0 text-xs text-gray-600">
                  {passedCount} of {skill.levels.length} passed
                </span>
              </div>

              <ol className="mt-3 grid gap-2">
                {skill.levels.map((level, index) => {
                  const levelSummary = summary?.levels[level.id];
                  const status: LevelStatus =
                    levelSummary?.status ?? (index === 0 ? "open" : "locked");
                  const isContinue =
                    status === "open" && level.id === continueId;
                  const progressLabel = formatLevelProgress(levelSummary);

                  return (
                    <li key={level.id}>
                      <Link
                        href={`/practice/${level.id}`}
                        className={cardClassName(status, isContinue)}
                      >
                        <span className="flex items-baseline justify-between gap-2">
                          <span>
                            <span className="font-semibold">
                              Level {index + 1}
                            </span>
                            <span
                              className={
                                status === "locked"
                                  ? "text-gray-500"
                                  : "text-gray-700"
                              }
                            >
                              {" "}
                              · {level.name}
                            </span>
                          </span>
                          <span className="shrink-0 text-xs text-gray-500">
                            {itemCount(level)}
                          </span>
                        </span>

                        <span className="flex flex-wrap items-center justify-between gap-2">
                          <StatusBadge
                            status={status}
                            isContinue={isContinue}
                          />
                          {progressLabel !== null && (
                            <span className="text-xs text-gray-600">
                              {progressLabel}
                            </span>
                          )}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ol>

              {skillSummary?.reviewAvailable ? (
                <Link
                  href={`/practice/review/${skill.id}`}
                  aria-label={`Review weak spots (${skill.name})`}
                  className="mt-3 inline-flex min-h-11 items-center justify-center rounded-lg border-2 border-gray-900 bg-white px-4 py-2 text-sm font-medium text-gray-900 hover:bg-gray-50"
                >
                  Review weak spots
                </Link>
              ) : (
                (skillSummary?.itemsAnsweredAllTime ?? 0) > 0 && (
                  <p className="mt-3 text-xs text-gray-500">
                    Review unlocks at {REVIEW_MIN_ITEMS} items (
                    {skillSummary?.itemsAnsweredAllTime ?? 0}/{REVIEW_MIN_ITEMS}
                    )
                  </p>
                )
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
