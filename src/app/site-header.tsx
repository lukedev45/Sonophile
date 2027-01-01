"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { DAILY_GOAL_OPTIONS, type DailyGoal } from "@/learning";
import { openGuestStore } from "@/progress";
import { authClient } from "./auth-client";
import { notifySummaryChanged, useLearningSummary } from "./learning-summary";
import { SonophileLogo } from "./sonophile-logo";
import { ThemeToggle } from "./theme-toggle";

function formatStreak(days: number): string {
  return days === 1 ? "1 day" : `${days} days`;
}

/**
 * Compact top navigation bar. Renders safely on static pages without touching
 * the database at build time; displays streak in days and total XP right away
 * (0 days / 0 XP for new visitors), plus a small daily-goal menu for guests.
 */
export function SiteHeader() {
  const { data } = authClient.useSession();
  const user = data?.user;
  const { mode, summary } = useLearningSummary();
  const [goalMenuOpen, setGoalMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!goalMenuOpen) return;
    const activeOption =
      dialogRef.current?.querySelector<HTMLButtonElement>(
        'button[aria-pressed="true"]',
      ) ?? dialogRef.current?.querySelector<HTMLButtonElement>("button");
    activeOption?.focus();

    function onPointerDown(event: MouseEvent): void {
      if (
        menuRef.current !== null &&
        event.target instanceof Node &&
        !menuRef.current.contains(event.target)
      ) {
        setGoalMenuOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent): void {
      if (event.key === "Escape") {
        setGoalMenuOpen(false);
        triggerRef.current?.focus();
      }
    }
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [goalMenuOpen]);

  const streakDays = summary?.currentStreak ?? 0;
  const totalXp = summary?.totalXp ?? 0;
  const goalTarget = summary?.dailyGoal.target ?? 1;
  const sessionsToday = summary?.dailyGoal.sessionsToday ?? 0;

  function handleGuestGoalSelect(goal: DailyGoal): void {
    const store = openGuestStore(() => window.localStorage);
    store.setDailyGoal(goal);
    notifySummaryChanged();
    setGoalMenuOpen(false);
    triggerRef.current?.focus();
  }

  return (
    <header className="border-b border-border bg-surface/80">
      <nav
        aria-label="Primary"
        className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2.5 text-sm lg:py-3"
      >
        <div className="order-1 flex items-center gap-3 sm:gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 font-semibold text-ink"
          >
            <SonophileLogo className="size-7 shrink-0" />
            Sonophile
          </Link>
          <Link href="/practice" className="text-ink-secondary hover:text-ink">
            Practice
          </Link>
          <Link href="/stats" className="text-ink-secondary hover:text-ink">
            Stats
          </Link>
        </div>

        <div className="order-3 flex w-full flex-wrap items-center justify-between gap-x-2 gap-y-1.5 lg:order-2 lg:ml-auto lg:w-auto lg:justify-end lg:gap-3">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 lg:gap-3">
            <div
              role="group"
              aria-label={`Progress summary: streak ${formatStreak(streakDays)}, ${totalXp} XP`}
              className="flex items-center gap-1.5 text-xs font-medium text-ink sm:gap-2 sm:text-sm"
            >
              <span
                data-testid="header-streak"
                className="inline-flex items-center rounded-full border border-border-strong bg-surface-subtle px-2 py-0.5 sm:px-2.5 sm:py-1"
              >
                {formatStreak(streakDays)}
              </span>
              <span
                data-testid="header-xp"
                className="inline-flex items-center rounded-full border border-border-strong bg-surface-subtle px-2 py-0.5 sm:px-2.5 sm:py-1"
              >
                {totalXp} XP
              </span>
            </div>

            {mode === "guest" && !user && (
              <div
                ref={menuRef}
                className="relative"
                onBlur={(event) => {
                  if (
                    goalMenuOpen &&
                    !(
                      event.relatedTarget instanceof Node &&
                      menuRef.current?.contains(event.relatedTarget)
                    )
                  ) {
                    setGoalMenuOpen(false);
                  }
                }}
              >
                <button
                  ref={triggerRef}
                  type="button"
                  aria-expanded={goalMenuOpen}
                  aria-haspopup="dialog"
                  aria-label={`Goal: ${sessionsToday}/${goalTarget}, daily goal settings`}
                  onClick={() => setGoalMenuOpen((open) => !open)}
                  className="inline-flex min-h-9 items-center rounded-md border border-border-strong bg-surface px-2 py-1 text-xs font-medium text-ink hover:bg-surface-subtle sm:px-2.5 sm:py-1.5 sm:text-sm"
                >
                  Goal: {sessionsToday}/{goalTarget}
                </button>
                {goalMenuOpen && (
                  <div
                    ref={dialogRef}
                    role="dialog"
                    aria-label="Daily goal"
                    className="absolute left-1/2 z-20 mt-2 w-60 -translate-x-1/2 rounded-lg border border-border-strong bg-surface p-3 shadow-md sm:left-0 sm:translate-x-0 lg:right-0 lg:left-auto"
                  >
                    <p className="text-xs font-semibold text-ink">Daily goal</p>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {sessionsToday} of {goalTarget}{" "}
                      {goalTarget === 1 ? "session" : "sessions"} today
                    </p>
                    <div className="mt-2 grid grid-cols-3 gap-1.5">
                      {DAILY_GOAL_OPTIONS.map((option) => {
                        const active = option === goalTarget;
                        return (
                          <button
                            key={option}
                            type="button"
                            aria-pressed={active}
                            onClick={() => handleGuestGoalSelect(option)}
                            className={
                              active
                                ? "min-h-10 rounded-md bg-accent px-2 py-1.5 text-xs font-medium text-accent-ink"
                                : "min-h-10 rounded-md border border-border-strong bg-surface px-2 py-1.5 text-xs font-medium text-ink hover:bg-surface-subtle"
                            }
                          >
                            {option} / day
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <ThemeToggle />
        </div>

        {user ? (
          <Link
            href="/account"
            className="order-2 inline-flex min-h-9 max-w-32 shrink-0 items-center truncate rounded-md border border-border-strong bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-subtle sm:max-w-48 sm:px-3 sm:text-sm lg:order-3"
          >
            {user.name || user.email}
          </Link>
        ) : (
          <Link
            href="/sign-in"
            className="order-2 inline-flex min-h-9 shrink-0 items-center rounded-md border border-border-strong bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-subtle sm:px-3 sm:text-sm lg:order-3"
          >
            Sign in
          </Link>
        )}
      </nav>
    </header>
  );
}
