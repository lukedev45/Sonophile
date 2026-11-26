"use client";

import Link from "next/link";
import {
  type ReactNode,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { randomSeed } from "@/lib/random-seed";
import { newAttemptId, openGuestStore } from "@/progress";
import { elementAt } from "@/theory";
import { createExerciseController } from "./exercise-controller";
import { FeedbackScreen } from "./feedback-screen";
import { keyAction } from "./keyboard";
import type { LevelEntry } from "./level-list";
import { usePlayer } from "./player-provider";
import { QuestionScreen } from "./question-screen";
import { SilentSwitchHint } from "./silent-switch-hint";
import { StartScreen } from "./start-screen";
import { stopWhenPageIsLeft } from "./stop-on-leave";
import { SummaryScreen } from "./summary-screen";

/** A dictation session at one level, from the Start tap to the summary. */
export function Exercise({ entry }: Readonly<{ entry: LevelEntry }>) {
  const player = usePlayer();
  // Creating the controller plays and stores nothing, so it is safe during
  // server rendering. The seed made there is thrown away; the browser makes
  // its own, and nothing the start screen shows depends on it.
  const [controller] = useState(() =>
    createExerciseController(entry.level, randomSeed(), {
      player,
      store: openGuestStore(() => window.localStorage),
      now: () => performance.now(),
      today: () => new Date(),
      newAttemptId: () => newAttemptId(),
    }),
  );
  const session = useSyncExternalStore(
    controller.subscribe,
    controller.getSession,
    controller.getSession,
  );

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

  // Sound never plays on where the question cannot be seen: it stops when
  // this exercise closes (for the level list or another level, since the
  // player outlives it), and whenever the page is left or hidden.
  useEffect(() => {
    const stopListening = stopWhenPageIsLeft(player, { window, document });
    return () => {
      stopListening();
      player.stop();
    };
  }, [player]);

  const { phase } = session;
  const total = session.questions.length;
  let screen: ReactNode;
  switch (phase.name) {
    case "ready":
    case "loading":
      screen = (
        <StartScreen
          level={entry.level}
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
          question={elementAt(session.questions, phase.current.index)}
          current={phase.current}
          total={total}
          vocabulary={session.vocabulary}
          send={controller.send}
        />
      );
      break;
    case "feedback":
      screen = (
        <FeedbackScreen
          result={phase.result}
          total={total}
          send={controller.send}
        />
      );
      break;
    case "summary":
      screen = (
        <SummaryScreen
          summary={phase.summary}
          nextLevelId={entry.nextId}
          onAgain={() => controller.restart(randomSeed())}
        />
      );
      break;
  }

  return (
    <main className="mx-auto max-w-md px-4 py-8">
      <p className="text-sm">
        <Link href="/practice" className="text-gray-600 underline">
          All levels
        </Link>
      </p>
      <h1 className="mt-2 text-xl font-bold">
        Level {entry.number}: {entry.level.name}
      </h1>
      <div className="mt-6">{screen}</div>
      {/* Only until the first answer: by then any missing sound is noticed. */}
      {session.results.length === 0 && phase.name !== "feedback" && (
        <SilentSwitchHint />
      )}
    </main>
  );
}
