"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { DAILY_GOAL_OPTIONS, type DailyGoal } from "@/learning";
import {
  browserTimeZone,
  flushPendingUploads,
  openGuestStore,
  updateServerDailyGoal,
} from "@/progress";
import { authClient } from "../auth-client";
import { GuestImportBanner } from "../guest-import-banner";
import { notifySummaryChanged, useLearningSummary } from "../learning-summary";

export type AccountPanelProps = Readonly<{
  name: string;
  email: string;
  initialDailyGoal: DailyGoal;
}>;

export function AccountPanel({
  name,
  email,
  initialDailyGoal,
}: AccountPanelProps) {
  const router = useRouter();
  const { refetch } = authClient.useSession();
  const { summary, refresh } = useLearningSummary();
  const [dailyGoal, setDailyGoal] = useState<DailyGoal>(initialDailyGoal);
  const [savingGoal, setSavingGoal] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [unsentWarningCount, setUnsentWarningCount] = useState<number | null>(
    null,
  );
  const [confirmation, setConfirmation] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeGoal = summary?.dailyGoal.target ?? dailyGoal;
  const sessionsToday = summary?.dailyGoal.sessionsToday ?? 0;

  async function handleGoalChange(nextGoal: DailyGoal): Promise<void> {
    if (nextGoal === activeGoal || savingGoal) return;
    setSavingGoal(true);
    setError(null);
    const result = await updateServerDailyGoal(
      (url, init) => fetch(url, init),
      nextGoal,
      browserTimeZone(),
    );
    setSavingGoal(false);
    if (!result.ok) {
      setError("Could not update your daily goal right now.");
      return;
    }
    setDailyGoal(nextGoal);
    notifySummaryChanged();
    await refresh();
  }

  async function completeSignOut(): Promise<void> {
    setSigningOut(true);
    setError(null);
    const result = await authClient.signOut();
    if (result.error) {
      setError(result.error.message ?? "Could not sign out.");
      setSigningOut(false);
      return;
    }
    router.push("/");
    router.refresh();
  }

  async function handleSignOutClick(): Promise<void> {
    setSigningOut(true);
    setError(null);
    const store = openGuestStore(() => window.localStorage);
    if (store.pendingUploads().length > 0) {
      const flushed = await flushPendingUploads(store, (url, init) =>
        fetch(url, init),
      );
      if (flushed.remaining > 0) {
        setUnsentWarningCount(flushed.remaining);
        setSigningOut(false);
        return;
      }
    }
    await completeSignOut();
  }

  async function handleDelete(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    if (confirmation !== "DELETE") return;

    setDeleting(true);
    setError(null);

    const response = await fetch("/api/account", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirmation }),
    });

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as {
        message?: string;
      } | null;
      setError(body?.message ?? "Could not delete your account.");
      setDeleting(false);
      return;
    }

    // Refresh client session atom so SiteHeader switches back to "Sign in".
    await refetch();
    router.push("/");
    router.refresh();
  }

  return (
    <div className="grid gap-8">
      <GuestImportBanner
        onImported={() => {
          notifySummaryChanged();
          void refresh();
        }}
      />

      <section aria-labelledby="goal-heading" className="grid gap-3">
        <h2 id="goal-heading" className="text-lg font-semibold">
          Daily goal
        </h2>
        <p className="text-sm text-gray-700">
          Choose how many finished sessions you aim for each day. Today:{" "}
          <strong>
            {sessionsToday} of {activeGoal}{" "}
            {activeGoal === 1 ? "session" : "sessions"}
          </strong>
          .
        </p>
        <div
          role="group"
          aria-label="Daily session target"
          className="grid grid-cols-3 gap-2"
        >
          {DAILY_GOAL_OPTIONS.map((option) => {
            const selected = option === activeGoal;
            return (
              <button
                key={option}
                type="button"
                disabled={savingGoal}
                aria-pressed={selected}
                onClick={() => void handleGoalChange(option)}
                className={
                  selected
                    ? "min-h-11 rounded-lg bg-black px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
                    : "min-h-11 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-900 hover:bg-gray-50 disabled:opacity-50"
                }
              >
                {option} {option === 1 ? "session" : "sessions"}
              </button>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="profile-heading" className="grid gap-3">
        <h2 id="profile-heading" className="text-lg font-semibold">
          Profile
        </h2>
        <dl className="grid gap-2 rounded-lg border border-gray-200 p-4 text-sm">
          <div>
            <dt className="text-gray-600">Name</dt>
            <dd className="font-medium text-gray-900">{name}</dd>
          </div>
          <div>
            <dt className="text-gray-600">Email</dt>
            <dd className="font-medium text-gray-900">{email}</dd>
          </div>
        </dl>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={signingOut}
            onClick={() => void handleSignOutClick()}
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-gray-900 px-4 py-2 text-sm font-medium text-gray-900 hover:bg-gray-50 disabled:opacity-50"
          >
            {signingOut ? "Signing out..." : "Sign out"}
          </button>
          <a
            href="/api/account/export"
            download="sonophile-data.json"
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-900 hover:bg-gray-50"
          >
            Download my data
          </a>
        </div>

        {unsentWarningCount !== null && (
          <div
            role="alert"
            className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
          >
            <p className="font-medium">
              You have {unsentWarningCount} unsent{" "}
              {unsentWarningCount === 1 ? "question" : "questions"} on this
              device that could not reach the server. Sign out anyway?
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={signingOut}
                onClick={() => void completeSignOut()}
                className="inline-flex min-h-10 items-center justify-center rounded-md bg-amber-900 px-3 py-1.5 font-medium text-white disabled:opacity-50"
              >
                Sign out anyway
              </button>
              <button
                type="button"
                disabled={signingOut}
                onClick={() => setUnsentWarningCount(null)}
                className="inline-flex min-h-10 items-center justify-center rounded-md border border-amber-400 bg-white px-3 py-1.5 font-medium text-amber-950 disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>

      <section
        aria-labelledby="delete-heading"
        className="grid gap-3 rounded-lg border border-red-200 p-4"
      >
        <h2 id="delete-heading" className="text-lg font-semibold text-red-900">
          Delete my account
        </h2>
        <p className="text-sm text-gray-700">
          Deleting your account permanently removes your profile, sessions and
          all saved practice attempts right away. This cannot be undone.
        </p>
        <form
          onSubmit={(event) => void handleDelete(event)}
          className="grid gap-3"
        >
          <label htmlFor="delete-confirmation" className="text-sm font-medium">
            Type <span className="font-mono font-bold">DELETE</span> to confirm
          </label>
          <input
            id="delete-confirmation"
            type="text"
            autoComplete="off"
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            placeholder="DELETE"
            className="min-h-11 rounded-lg border border-gray-300 px-3 py-2 text-base"
          />
          <button
            type="submit"
            disabled={deleting || confirmation !== "DELETE"}
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-40"
          >
            {deleting ? "Deleting..." : "Delete my account"}
          </button>
        </form>
      </section>

      {error !== null && (
        <p
          role="alert"
          className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900"
        >
          {error}
        </p>
      )}
    </div>
  );
}
