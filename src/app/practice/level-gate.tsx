"use client";

import Link from "next/link";
import { PASS_SCORE_PERCENT } from "@/learning";
import { useLearningSummary } from "../learning-summary";
import { Exercise } from "./exercise";
import { type LevelEntry, levelEntry, levelTitle } from "./level-list";
import { primaryButton, secondaryButton } from "./styles";

/**
 * Guards `/practice/[levelId]` against starting locked levels (whether reached
 * from the path or by typed URL). Level 1 of every skill renders immediately;
 * level 2+ checks the visitor's summary and, if locked, explains which level
 * to pass first and links to it.
 */
export function LevelGate({ entry }: Readonly<{ entry: LevelEntry }>) {
  const { status, summary } = useLearningSummary();

  if (entry.number === 1) {
    return <Exercise entry={entry} />;
  }

  if (status === "loading" && summary === null) {
    return (
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-md px-4 py-8"
      >
        <p className="text-sm">
          <Link href="/practice" className="text-ink-muted underline">
            All levels
          </Link>
        </p>
        <h1 className="mt-2 text-xl font-bold">{levelTitle(entry)}</h1>
        <p className="mt-6 text-sm text-ink-muted" role="status">
          Checking your progress…
        </p>
      </main>
    );
  }

  const levelSummary = summary?.levels[entry.level.id];
  const isLocked =
    levelSummary === undefined || levelSummary.status === "locked";

  if (!isLocked) {
    return <Exercise entry={entry} />;
  }

  const previousEntry =
    entry.previousId !== undefined ? levelEntry(entry.previousId) : undefined;
  const previousLocked =
    previousEntry !== undefined &&
    summary?.levels[previousEntry.level.id]?.status === "locked";

  // Find the skill's first open, unpassed level so visitors who typed a deep
  // locked URL (e.g. level 5 while on level 1) also have a one-tap unlocked path.
  const firstOpenLevel = entry.skill.levels.find((candidate) => {
    const candidateSummary = summary?.levels[candidate.id];
    return candidateSummary?.status === "open";
  });
  const openEntry =
    firstOpenLevel !== undefined ? levelEntry(firstOpenLevel.id) : undefined;

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto max-w-md px-4 py-8"
    >
      <p className="text-sm">
        <Link href="/practice" className="text-ink-muted underline">
          All levels
        </Link>
      </p>
      <h1 className="mt-2 text-xl font-bold">{levelTitle(entry)}</h1>

      <section
        aria-label="Locked level"
        className="mt-6 grid gap-4 rounded-xl border border-dashed border-border-strong bg-surface-subtle p-5"
      >
        <div className="flex items-center gap-2 font-semibold text-ink">
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            className="size-5 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
          >
            <rect x="3.5" y="7.5" width="9" height="6" rx="1.2" />
            <path d="M5.5 7.5V5.5a2.5 2.5 0 0 1 5 0v2" />
          </svg>
          <span>This level is locked</span>
        </div>

        {previousEntry !== undefined && (
          <p className="text-sm text-ink-secondary">
            Pass <strong>{levelTitle(previousEntry)}</strong> with{" "}
            {PASS_SCORE_PERCENT}% or more in a finished session to unlock this
            level.
          </p>
        )}

        <div className="grid gap-2">
          {previousEntry !== undefined && (
            <Link
              href={`/practice/${previousEntry.level.id}`}
              className={previousLocked ? secondaryButton : primaryButton}
            >
              Pass {levelTitle(previousEntry)} first
            </Link>
          )}
          {previousLocked &&
            openEntry !== undefined &&
            openEntry.level.id !== previousEntry?.level.id && (
              <Link
                href={`/practice/${openEntry.level.id}`}
                className={primaryButton}
              >
                Continue with {levelTitle(openEntry)}
              </Link>
            )}
          <Link href="/practice" className={secondaryButton}>
            Back to path
          </Link>
        </div>
      </section>
    </main>
  );
}
