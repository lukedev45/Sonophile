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
        className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 text-sm"
      >
        <div className="flex items-center gap-4">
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

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <div
            role="group"
            aria-label={`Progress summary: streak ${formatStreak(streakDays)}, ${totalXp} XP`}
            className="flex items-center gap-2 text-xs font-medium text-ink sm:text-sm"
          >
            <span
              data-testid="header-streak"
              className="inline-flex items-center rounded-full border border-border-strong bg-surface-subtle px-2.5 py-1"
            >
              {formatStreak(streakDays)}
            </span>
            <span
              data-testid="header-xp"
              className="inline-flex items-center rounded-full border border-border-strong bg-surface-subtle px-2.5 py-1"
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
                className="inline-flex min-h-9 items-center rounded-md border border-border-strong bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-subtle sm:text-sm"
              >
                Goal: {sessionsToday}/{goalTarget}
              </button>
              {goalMenuOpen && (
                <div
                  ref={dialogRef}
                  role="dialog"
                  aria-label="Daily goal"
                  className="absolute right-0 z-20 mt-2 w-60 rounded-lg border border-border-strong bg-surface p-3 shadow-md"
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

          <ThemeToggle />

          {user ? (
            <Link
              href="/account"
              className="inline-flex min-h-9 items-center rounded-md border border-border-strong bg-surface px-3 py-1.5 font-medium text-ink hover:bg-surface-subtle"
            >
              {user.name || user.email}
            </Link>
          ) : (
            <Link
              href="/sign-in"
              className="inline-flex min-h-9 items-center rounded-md border border-border-strong bg-surface px-3 py-1.5 font-medium text-ink hover:bg-surface-subtle"
            >
              Sign in
            </Link>
          )}
        </div>
      </nav>
    </header>
  );
}
