"use client";

import { useCallback, useEffect, useState } from "react";
import type { LearningSummary } from "@/learning";
import {
  browserTimeZone,
  fetchServerSummary,
  flushPendingUploads,
  openGuestStore,
  summarizeGuestProgress,
} from "@/progress";
import { authClient } from "./auth-client";

const listeners = new Set<() => void>();

/**
 * Notifies mounted summary consumers (header, path, landing page, stats) to
 * re-read local guest progress or re-fetch `GET /api/me/summary`.
 */
export function notifySummaryChanged(): void {
  for (const listener of listeners) listener();
}

export type LearningSummaryState = Readonly<{
  status: "loading" | "ready" | "error";
  mode: "guest" | "account";
  summary: LearningSummary | null;
  /** Signed-in attempts still waiting in local storage to sync to the server. */
  pendingUploadCount: number;
  refresh: () => Promise<void>;
}>;

/**
 * Shared client hook for Phase 5 summary data.
 * - Signed out: computes `LearningSummary` locally from `sonophile.guest`.
 * - Signed in: flushes pending uploads and loads `GET /api/me/summary` from
 *   server-checked attempts only; unsent attempts are counted in
 *   `pendingUploadCount` ("waiting to sync") and never counted as XP.
 */
export function useLearningSummary(): LearningSummaryState {
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const isSignedIn = Boolean(session?.user);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [summary, setSummary] = useState<LearningSummary | null>(null);
  const [pendingUploadCount, setPendingUploadCount] = useState(0);

  const refresh = useCallback(async () => {
    const store = openGuestStore(() => window.localStorage);
    const timeZone = browserTimeZone();

    if (!isSignedIn) {
      setSummary(summarizeGuestProgress(store, { timeZone }));
      setPendingUploadCount(0);
      setStatus("ready");
      return;
    }

    const flushed = await flushPendingUploads(store, (url, init) =>
      fetch(url, init),
    );
    setPendingUploadCount(flushed.remaining);

    const result = await fetchServerSummary((url, init) => fetch(url, init), {
      timeZone,
    });
    if (result.ok) {
      setSummary(result.summary);
      setStatus("ready");
    } else {
      setStatus((prev) => (prev === "ready" ? "ready" : "error"));
    }
  }, [isSignedIn]);

  useEffect(() => {
    if (sessionPending) return;
    let active = true;
    const run = () => {
      if (!active) return;
      void refresh();
    };
    run();

    listeners.add(run);
    window.addEventListener("storage", run);
    if (isSignedIn) {
      window.addEventListener("online", run);
    }

    return () => {
      active = false;
      listeners.delete(run);
      window.removeEventListener("storage", run);
      if (isSignedIn) {
        window.removeEventListener("online", run);
      }
    };
  }, [isSignedIn, sessionPending, refresh]);

  return {
    status: sessionPending ? "loading" : status,
    mode: isSignedIn ? "account" : "guest",
    summary,
    pendingUploadCount,
    refresh,
  };
}
