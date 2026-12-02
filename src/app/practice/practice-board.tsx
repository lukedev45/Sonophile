"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { SKILLS } from "@/exercises";
import {
  computeLevelProgress,
  fetchServerProgress,
  flushPendingUploads,
  openGuestStore,
  type ProgressByLevel,
} from "@/progress";
import { authClient } from "../auth-client";
import { GuestImportBanner } from "../guest-import-banner";
import { formatLevelProgress } from "./format-progress";
import { itemCount } from "./level-list";

/**
 * Renders every skill and level on `/practice` with per-level progress:
 * computed locally from `sonophile.guest` while signed out, and loaded from
 * `GET /api/progress` (after flushing any pending uploads) while signed in.
 */
export function PracticeBoard() {
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const isSignedIn = Boolean(session?.user);
  const [levels, setLevels] = useState<ProgressByLevel>({});
  const [unsentCount, setUnsentCount] = useState(0);

  const loadProgress = useCallback(async () => {
    const store = openGuestStore(() => window.localStorage);

    if (!isSignedIn) {
      setLevels(computeLevelProgress(store.attempts()));
      setUnsentCount(0);
      return;
    }

    // Flush any queued offline attempts first so server progress is up to date.
    const flushed = await flushPendingUploads(store, (url, init) =>
      fetch(url, init),
    );
    setUnsentCount(flushed.remaining);

    const server = await fetchServerProgress((url, init) => fetch(url, init));
    if (server.ok) {
      setLevels(server.levels);
    }
  }, [isSignedIn]);

  useEffect(() => {
    if (sessionPending) return;
    let active = true;
    const run = async () => {
      if (!active) return;
      await loadProgress();
    };
    void run();

    if (!isSignedIn) {
      return () => {
        active = false;
      };
    }

    const onOnline = () => {
      void loadProgress();
    };
    window.addEventListener("online", onOnline);
    return () => {
      active = false;
      window.removeEventListener("online", onOnline);
    };
  }, [isSignedIn, sessionPending, loadProgress]);

  return (
    <div className="mt-6 grid gap-6">
      {isSignedIn && (
        <GuestImportBanner onImported={() => void loadProgress()} />
      )}

      {isSignedIn && unsentCount > 0 && (
        <p
          role="status"
          className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
        >
          {unsentCount} unsent {unsentCount === 1 ? "question" : "questions"}{" "}
          waiting to sync when back online.
        </p>
      )}

      <div className="grid gap-8">
        {SKILLS.map((skill) => (
          <section key={skill.id} aria-labelledby={skill.id}>
            <h2 id={skill.id} className="text-xl font-semibold">
              {skill.name}
            </h2>
            <ol className="mt-3 grid gap-2">
              {skill.levels.map((level, index) => {
                const progressLabel = formatLevelProgress(levels[level.id]);
                return (
                  <li key={level.id}>
                    <Link
                      href={`/practice/${level.id}`}
                      className="flex min-h-11 flex-col gap-1 rounded-lg border border-gray-300 px-4 py-3 hover:bg-gray-50"
                    >
                      <span className="flex items-baseline justify-between gap-3">
                        <span>
                          <span className="font-semibold">
                            Level {index + 1}
                          </span>
                          <span className="text-gray-700"> · {level.name}</span>
                        </span>
                        <span className="shrink-0 text-sm text-gray-500">
                          {itemCount(level)}
                        </span>
                      </span>
                      {progressLabel !== null && (
                        <span className="text-xs text-gray-600">
                          {progressLabel}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
      </div>
    </div>
  );
}
