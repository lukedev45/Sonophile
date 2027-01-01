"use client";

import Link from "next/link";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { instrumentLabel } from "@/audio";
import {
  levelById,
  questionVocabulary,
  type Skill,
  type SkillId,
  SKILLS,
} from "@/exercises";
import {
  REVIEW_MIN_ITEMS,
  REVIEW_SESSION_LENGTH,
  type ReviewQuestionSpec,
  type SessionOutcome,
} from "@/learning";
import {
  browserTimeZone,
  fetchServerReview,
  fetchServerSummary,
  flushPendingUploads,
  type GuestStore,
  newAttemptId,
  newSessionId,
  openGuestStore,
  selectGuestReviewQuestions,
  summarizeGuestSession,
} from "@/progress";
import { elementAt } from "@/theory";
import { authClient } from "../auth-client";
import { notifySummaryChanged, useLearningSummary } from "../learning-summary";
import { stopWhenPageIsLeft } from "../stop-on-leave";
import { sessionSeed } from "../test-mode";
import { createReviewController } from "./exercise-controller";
import { exerciseCopy } from "./exercise-definition";
import { FeedbackScreen } from "./feedback-screen";
import { keyAction } from "./keyboard";
import { InstrumentPicker } from "./instrument-picker";
import { usePlayer, usePracticeInstrument } from "./player-provider";
import { QuestionScreen } from "./question-screen";
import { SilentSwitchHint } from "./silent-switch-hint";
import { StartScreen } from "./start-screen";
import { primaryButton, secondaryButton } from "./styles";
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
  | Readonly<{ sessionId: string; status: "waiting" }>
  | Readonly<{ sessionId: string; status: "ready"; outcome: SessionOutcome }>
  | null;

type RunnerProps = Readonly<{
  skill: Skill;
  initialSpecs: readonly ReviewQuestionSpec[];
  isSignedIn: boolean;
  onRequestNewReview: () => Promise<readonly ReviewQuestionSpec[] | null>;
}>;

function ReviewSessionRunner({
  skill,
  initialSpecs,
  isSignedIn,
  onRequestNewReview,
}: RunnerProps) {
  const player = usePlayer();
  const { instrument, setInstrument } = usePracticeInstrument();
  const { summary: learningSummary } = useLearningSummary();
  const [serverOutcome, setServerOutcome] = useState<ServerOutcomeState>(null);
  const [reloading, setReloading] = useState(false);

  const [{ controller, setSignedIn }] = useState(() => {
    const syncingStore = createSyncingStore();
    syncingStore.setSignedIn(isSignedIn);
    return {
      setSignedIn: syncingStore.setSignedIn,
      controller: createReviewController(skill, initialSpecs, {
        player,
        store: syncingStore,
        now: () => performance.now(),
        today: () => new Date(),
        timeZone: () => browserTimeZone(),
        sessionKind: "review",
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

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      const current = controller.getSession();
      const activeVocab =
        current.phase.name === "listening" || current.phase.name === "answering"
          ? questionVocabulary(current, current.phase.current.index)
          : current.vocabulary;
      const action = keyAction(event, current.phase.name, activeVocab);
      if (action === undefined) return;
      event.preventDefault();
      controller.send(action);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [controller]);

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

  const handleReviewAgain = useCallback(async () => {
    setReloading(true);
    try {
      const nextSpecs = await onRequestNewReview();
      if (nextSpecs !== null && nextSpecs.length > 0) {
        controller.restartWith(nextSpecs);
      }
    } finally {
      setReloading(false);
    }
  }, [controller, onRequestNewReview]);

  const firstLevel = skill.levels[0];
  const defaultCopy =
    firstLevel !== undefined
      ? exerciseCopy(firstLevel)
      : exerciseCopy(levelById("melody-major-1"));

  const total = session.questions.length;
  let screen: ReactNode;
  switch (phase.name) {
    case "ready":
    case "loading":
      screen = (
        <StartScreen
          description={`${REVIEW_SESSION_LENGTH} questions focused on what you miss most in ${skill.name}, drawn from your open levels.`}
          instrumentName={instrumentLabel(instrument)}
          loading={phase.name === "loading"}
          loadFailed={phase.name === "ready" && phase.loadFailed}
          onStart={() => controller.send({ type: "start" })}
        />
      );
      break;
    case "listening":
    case "answering": {
      const activeQuestion = elementAt(session.questions, phase.current.index);
      const questionCopy = exerciseCopy(levelById(activeQuestion.levelId));
      screen = (
        <QuestionScreen
          itemCount={activeQuestion.items.length}
          current={phase.current}
          total={total}
          vocabulary={questionVocabulary(session, phase.current.index)}
          copy={questionCopy}
          activeSound={activeSound}
          send={controller.send}
        />
      );
      break;
    }
    case "feedback": {
      const feedbackCopy = exerciseCopy(
        levelById(phase.result.question.levelId),
      );
      screen = (
        <FeedbackScreen
          result={phase.result}
          total={total}
          copy={feedbackCopy}
          activeSound={activeSound}
          send={controller.send}
        />
      );
      break;
    }
    case "summary": {
      let resolvedOutcome: SessionOutcome | undefined;
      let waitingToSync = false;
      if (
        !isSignedIn &&
        activeSessionId !== null &&
        typeof window !== "undefined"
      ) {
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
          copy={defaultCopy}
          outcome={resolvedOutcome}
          waitingToSync={waitingToSync}
          nextLevelId={undefined}
          againLabel={reloading ? "Preparing review…" : "Review again"}
          backLabel="Back to path"
          onAgain={() => {
            void handleReviewAgain();
          }}
        />
      );
      break;
    }
  }

  return (
    <>
      <div className="mt-4">
        <InstrumentPicker
          instrument={instrument}
          disabled={phase.name === "loading"}
          onSelect={setInstrument}
        />
      </div>
      <div className="mt-6">{screen}</div>
      {session.results.length === 0 && <SilentSwitchHint />}
    </>
  );
}

type ServerReviewState =
  | Readonly<{ status: "idle" }>
  | Readonly<{ status: "loading" }>
  | Readonly<{ status: "error" }>
  | Readonly<{ status: "locked"; itemsAnswered: number }>
  | Readonly<{ status: "ready"; specs: readonly ReviewQuestionSpec[] }>;

/**
 * Entry point for `/practice/review/[skillId]`. Checks review eligibility
 * (>= 50 items in the skill), selects 10 weighted questions (locally for
 * guests; via `GET /api/me/review` for signed-in accounts), and runs the
 * review session.
 */
function GuestReviewRunner({
  skill,
  onRequestNewReview,
}: Readonly<{
  skill: Skill;
  onRequestNewReview: () => Promise<readonly ReviewQuestionSpec[] | null>;
}>) {
  const [initialSpecs] = useState<readonly ReviewQuestionSpec[]>(() => {
    const store = openGuestStore(() => window.localStorage);
    return selectGuestReviewQuestions(store, skill.id, sessionSeed(), {
      timeZone: browserTimeZone(),
    });
  });

  return (
    <ReviewSessionRunner
      skill={skill}
      initialSpecs={initialSpecs}
      isSignedIn={false}
      onRequestNewReview={onRequestNewReview}
    />
  );
}

export function ReviewExercise({ skillId }: Readonly<{ skillId: SkillId }>) {
  const skill = SKILLS.find((candidate) => candidate.id === skillId);
  const { data: authSession, isPending: authPending } = authClient.useSession();
  const isSignedIn = Boolean(authSession?.user);
  const { status: summaryStatus, summary } = useLearningSummary();
  const [serverReview, setServerReview] = useState<ServerReviewState>({
    status: "idle",
  });

  const loadSignedInSpecs = useCallback(async () => {
    setServerReview({ status: "loading" });
    const store = openGuestStore(() => window.localStorage);
    await flushPendingUploads(store, (url, init) => fetch(url, init));
    const result = await fetchServerReview((url, init) => fetch(url, init), {
      skillId,
      seed: sessionSeed(),
      timeZone: browserTimeZone(),
    });
    if (!result.ok) {
      setServerReview({ status: "error" });
      return null;
    }
    if (!result.review.reviewAvailable) {
      setServerReview({
        status: "locked",
        itemsAnswered: result.review.itemsAnswered,
      });
      return null;
    }
    setServerReview({ status: "ready", specs: result.review.questions });
    return result.review.questions;
  }, [skillId]);

  useEffect(() => {
    if (authPending || !isSignedIn) return;
    let cancelled = false;
    const run = async () => {
      const store = openGuestStore(() => window.localStorage);
      await flushPendingUploads(store, (url, init) => fetch(url, init));
      const result = await fetchServerReview((url, init) => fetch(url, init), {
        skillId,
        seed: sessionSeed(),
        timeZone: browserTimeZone(),
      });
      if (cancelled) return;
      if (!result.ok) {
        setServerReview({ status: "error" });
      } else if (!result.review.reviewAvailable) {
        setServerReview({
          status: "locked",
          itemsAnswered: result.review.itemsAnswered,
        });
      } else {
        setServerReview({ status: "ready", specs: result.review.questions });
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [authPending, isSignedIn, skillId]);

  const requestNewReview = useCallback(async (): Promise<
    readonly ReviewQuestionSpec[] | null
  > => {
    if (isSignedIn) {
      const result = await fetchServerReview((url, init) => fetch(url, init), {
        skillId,
        seed: sessionSeed(),
        timeZone: browserTimeZone(),
      });
      return result.ok && result.review.reviewAvailable
        ? result.review.questions
        : null;
    }
    const store = openGuestStore(() => window.localStorage);
    return selectGuestReviewQuestions(store, skillId, sessionSeed(), {
      timeZone: browserTimeZone(),
    });
  }, [isSignedIn, skillId]);

  if (skill === undefined) return null;

  const skillSummary = summary?.skills[skill.id];
  const firstLevelId = skill.levels[0]?.id ?? "melody-major-1";
  const practiceTarget =
    skill.levels.find((l) => summary?.levels[l.id]?.status === "open")?.id ??
    firstLevelId;

  const renderLocked = (itemsAnswered: number) => {
    const remaining = Math.max(0, REVIEW_MIN_ITEMS - itemsAnswered);
    return (
      <section
        data-testid="review-locked"
        className="mt-6 rounded-xl border border-dashed border-border-strong bg-surface-subtle p-6"
      >
        <h2 className="text-lg font-semibold text-ink">
          Review unlocks at {REVIEW_MIN_ITEMS} items
        </h2>
        <p className="mt-2 text-sm text-ink-secondary">
          You have answered {itemsAnswered} of {REVIEW_MIN_ITEMS} items in{" "}
          {skill.name}. Answer {remaining} more{" "}
          {remaining === 1 ? "item" : "items"} so we have enough history to
          focus on your weak spots.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href={`/practice/${practiceTarget}`} className={primaryButton}>
            Practise {skill.shortName}
          </Link>
          <Link href="/practice" className={secondaryButton}>
            Back to path
          </Link>
        </div>
      </section>
    );
  };

  let body: ReactNode;
  if (authPending || (summaryStatus === "loading" && summary === null)) {
    body = (
      <p className="mt-6 text-sm text-ink-muted" role="status">
        Preparing your review…
      </p>
    );
  } else if (isSignedIn) {
    switch (serverReview.status) {
      case "idle":
      case "loading":
        body = (
          <p className="mt-6 text-sm text-ink-muted" role="status">
            Preparing your review…
          </p>
        );
        break;
      case "error":
        body = (
          <section className="mt-6 rounded-xl border border-border bg-surface p-6">
            <h2 className="text-lg font-semibold text-ink">
              Could not prepare your review
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Check your connection and try again.
            </p>
            <button
              type="button"
              onClick={() => void loadSignedInSpecs()}
              className={`${primaryButton} mt-4`}
            >
              Try again
            </button>
          </section>
        );
        break;
      case "locked":
        body = renderLocked(serverReview.itemsAnswered);
        break;
      case "ready":
        body = (
          <ReviewSessionRunner
            skill={skill}
            initialSpecs={serverReview.specs}
            isSignedIn={true}
            onRequestNewReview={requestNewReview}
          />
        );
        break;
    }
  } else {
    const itemsAnswered = skillSummary?.itemsAnsweredAllTime ?? 0;
    if (!skillSummary?.reviewAvailable) {
      body = renderLocked(itemsAnswered);
    } else {
      body = (
        <GuestReviewRunner
          skill={skill}
          onRequestNewReview={requestNewReview}
        />
      );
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
      <h1 className="mt-2 text-xl font-bold">{skill.name} review</h1>
      {body}
    </main>
  );
}
