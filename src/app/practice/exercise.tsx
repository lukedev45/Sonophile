"use client";

import Link from "next/link";
import {
  type ReactNode,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { instrumentLabel } from "@/audio";
import { PASS_SCORE_PERCENT, type SessionOutcome } from "@/learning";
import {
  browserTimeZone,
  fetchServerSummary,
  flushPendingUploads,
  type GuestStore,
  newAttemptId,
  newSessionId,
  openGuestStore,
  summarizeGuestSession,
} from "@/progress";
import { elementAt } from "@/theory";
import { authClient } from "../auth-client";
import { notifySummaryChanged, useLearningSummary } from "../learning-summary";
import { stopWhenPageIsLeft } from "../stop-on-leave";
import { sessionSeed } from "../test-mode";
import { createExerciseController } from "./exercise-controller";
import { exerciseCopy } from "./exercise-definition";
import { FeedbackScreen } from "./feedback-screen";
import { keyAction } from "./keyboard";
import { type LevelEntry, levelTitle } from "./level-list";
import { InstrumentPicker } from "./instrument-picker";
import { usePlayer, usePracticeInstrument } from "./player-provider";
import { QuestionScreen } from "./question-screen";
import { SilentSwitchHint } from "./silent-switch-hint";
import { StartScreen } from "./start-screen";
import { SummaryScreen } from "./summary-screen";

function createSyncingStore(): GuestStore & {
  setSignedIn: (value: boolean) => void;
} {
  const guestStore = openGuestStore(() => window.localStorage);
  let signedIn = false;
  return {
    ...guestStore,
    setSignedIn: (value) => {
      signedIn = value;
    },
    save: (attempt) => {
      if (signedIn) {
        guestStore.enqueuePending(attempt);
        void flushPendingUploads(guestStore, (url, init) =>
          fetch(url, init),
        ).then(() => notifySummaryChanged());
      } else {
        guestStore.save(attempt);
        notifySummaryChanged();
      }
    },
  };
}

type ServerOutcomeState =
  | Readonly<{
      sessionId: string;
      status: "waiting";
    }>
  | Readonly<{
      sessionId: string;
      status: "ready";
      outcome: SessionOutcome;
    }>
  | null;

/** A practice session at one level, from the Start tap to the summary. */
export function Exercise({ entry }: Readonly<{ entry: LevelEntry }>) {
  const player = usePlayer();
  const { instrument, setInstrument } = usePracticeInstrument();
  const copy = exerciseCopy(entry.level);
  const { data: authSession } = authClient.useSession();
  const isSignedIn = Boolean(authSession?.user);
  const { summary: learningSummary } = useLearningSummary();
  const [serverOutcome, setServerOutcome] = useState<ServerOutcomeState>(null);

  // Creating the controller plays and stores nothing, so it is safe during
  // server rendering. When signed in, each finished question is saved locally
  // to the outbox first and immediately flushed to POST /api/attempts.
  const [{ controller, setSignedIn }] = useState(() => {
    const syncingStore = createSyncingStore();
    return {
      setSignedIn: syncingStore.setSignedIn,
      controller: createExerciseController(entry.level, sessionSeed(), {
        player,
        store: syncingStore,
        now: () => performance.now(),
        today: () => new Date(),
        timeZone: () => browserTimeZone(),
        newAttemptId: () => newAttemptId(),
        newSessionId: () => newSessionId(),
        isVisible: () => document.visibilityState === "visible",
      }),
    };
  });

  useEffect(() => {
    setSignedIn(isSignedIn);
    if (!isSignedIn) return;
    const store = openGuestStore(() => window.localStorage);
    const flush = () => {
      void flushPendingUploads(store, (url, init) => fetch(url, init)).then(
        () => notifySummaryChanged(),
      );
    };
    flush();
    window.addEventListener("online", flush);
    return () => window.removeEventListener("online", flush);
  }, [isSignedIn, setSignedIn]);

  const session = useSyncExternalStore(
    controller.subscribe,
    controller.getSession,
    controller.getSession,
  );
  const activeSound = useSyncExternalStore(
    controller.subscribe,
    controller.getActiveSound,
    controller.getActiveSound,
  );

  const { phase } = session;
  const activeSessionId = controller.getSessionId();

  // Load the server-computed session XP breakdown and streak notice for
  // signed-in users once the session enters the summary phase.
  useEffect(() => {
    if (!isSignedIn || phase.name !== "summary" || activeSessionId === null) {
      return;
    }

    let cancelled = false;
    const store = openGuestStore(() => window.localStorage);
    const timeZone = browserTimeZone();

    const loadSignedInOutcome = async () => {
      const flushed = await flushPendingUploads(store, (url, init) =>
        fetch(url, init),
      );
      if (cancelled) return;
      if (flushed.remaining > 0) {
        setServerOutcome({ sessionId: activeSessionId, status: "waiting" });
        notifySummaryChanged();
        return;
      }

      const server = await fetchServerSummary((url, init) => fetch(url, init), {
        timeZone,
        sessionId: activeSessionId,
      });
      if (cancelled) return;
      if (server.ok && server.sessionOutcome !== undefined) {
        setServerOutcome({
          sessionId: activeSessionId,
          status: "ready",
          outcome: server.sessionOutcome,
        });
        notifySummaryChanged();
      } else {
        setServerOutcome({ sessionId: activeSessionId, status: "waiting" });
      }
    };

    void loadSignedInOutcome();

    const onOnline = () => {
      void loadSignedInOutcome();
    };
    window.addEventListener("online", onOnline);
    return () => {
      cancelled = true;
      window.removeEventListener("online", onOnline);
    };
  }, [
    phase.name,
    activeSessionId,
    isSignedIn,
    learningSummary?.dailyGoal.target,
  ]);

  useEffect(() => {
    controller.setPlayer(player);
  }, [controller, player]);

  // Desktop shortcuts. The session is read when the key is pressed, not
  // when the listener was added, so it is never out of date.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      const current = controller.getSession();
      const action = keyAction(event, current.phase.name, current.vocabulary);
      if (action === undefined) return;
      event.preventDefault();
      controller.send(action);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [controller]);

  // Sound never plays where the question cannot be seen: it stops (and any
  // in-flight load is cancelled) when this exercise closes or whenever the
  // page is left or hidden.
  useEffect(() => {
    const stopListening = stopWhenPageIsLeft(() => controller.cancelOnLeave(), {
      window,
      document,
    });
    return () => {
      stopListening();
      controller.dispose();
    };
  }, [controller]);

  const total = session.questions.length;
  let screen: ReactNode;
  switch (phase.name) {
    case "ready":
    case "loading":
      screen = (
        <StartScreen
          description={copy.startDescription}
          instrumentName={instrumentLabel(instrument)}
          loading={phase.name === "loading"}
          loadFailed={phase.name === "ready" && phase.loadFailed}
          onStart={() => controller.send({ type: "start" })}
        />
      );
      break;
    case "listening":
    case "answering":
      screen = (
        <QuestionScreen
          itemCount={
            elementAt(session.questions, phase.current.index).items.length
          }
          current={phase.current}
          total={total}
          vocabulary={session.vocabulary}
          copy={copy}
          activeSound={activeSound}
          send={controller.send}
        />
      );
      break;
    case "feedback":
      screen = (
        <FeedbackScreen
          result={phase.result}
          total={total}
          copy={copy}
          activeSound={activeSound}
          send={controller.send}
        />
      );
      break;
    case "summary": {
      const nextStatus =
        entry.nextId !== undefined
          ? learningSummary?.levels[entry.nextId]?.status
          : undefined;
      const nextLevelUnlocked =
        entry.nextId !== undefined &&
        (nextStatus === "open" ||
          nextStatus === "passed" ||
          phase.summary.percentCorrect >= PASS_SCORE_PERCENT);

      let resolvedOutcome: SessionOutcome | undefined;
      let waitingToSync = false;
      if (
        !isSignedIn &&
        activeSessionId !== null &&
        typeof window !== "undefined"
      ) {
        // Re-computed from guest storage on render so changing the guest daily
        // goal in the header updates today's goal progress on screen at once.
        const store = openGuestStore(() => window.localStorage);
        resolvedOutcome = summarizeGuestSession(store, activeSessionId, {
          timeZone: browserTimeZone(),
        });
      } else if (
        serverOutcome !== null &&
        serverOutcome.sessionId === activeSessionId
      ) {
        if (serverOutcome.status === "ready") {
          resolvedOutcome = serverOutcome.outcome;
        } else {
          waitingToSync = true;
        }
      }

      screen = (
        <SummaryScreen
          summary={phase.summary}
          copy={copy}
          outcome={resolvedOutcome}
          waitingToSync={waitingToSync}
          nextLevelId={nextLevelUnlocked ? entry.nextId : undefined}
          lockedNextHint={
            entry.nextId !== undefined && !nextLevelUnlocked
              ? `Score ${PASS_SCORE_PERCENT}% or more to unlock Level ${entry.number + 1}.`
              : undefined
          }
          onAgain={() => controller.restart(sessionSeed())}
        />
      );
      break;
    }
  }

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
      <div className="mt-4">
        <InstrumentPicker
          instrument={instrument}
          disabled={phase.name === "loading"}
          onSelect={setInstrument}
        />
      </div>
      <div className="mt-6">{screen}</div>
      {/* Only until the first answer: by then any missing sound is noticed. */}
      {session.results.length === 0 && <SilentSwitchHint />}
    </main>
  );
}
