"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  createFakePlayer,
  createTonePlayer,
  type InstrumentId,
  instrumentLabel,
} from "@/audio";
import type { Sound } from "@/exercises";
import {
  type TasterMode,
  type TasterSample,
  tasterQuestion,
  tasterTimeline,
} from "./home-taster.logic";
import { answerButtonLabel, formatAnswer } from "./practice/format-answer";
import { primaryButton, secondaryButton } from "./practice/styles";
import { stopWhenPageIsLeft } from "./stop-on-leave";
import { sessionSeed, TEST_MODE } from "./test-mode";

type TasterPhase = "idle" | "loading" | "playing" | "ready" | "answered";

const MODE_OPTIONS: ReadonlyArray<{ mode: TasterMode; label: string }> = [
  { mode: "melody", label: "Melody (1, 3, 5)" },
  { mode: "harmony", label: "Chords (I, IV, V)" },
];

/**
 * Interactive 1-question ear-training taster on the landing page. Loads audio
 * only on the first click, never writes to localStorage, and leaves the
 * guest practice path and returning-visitor state completely untouched.
 */
export function HomeTaster({
  instrument,
}: Readonly<{ instrument: InstrumentId }>) {
  const [player] = useState(() =>
    TEST_MODE
      ? createFakePlayer(instrument, { finishesItself: true })
      : createTonePlayer(instrument),
  );
  const playerState = useSyncExternalStore(
    player.subscribe,
    player.getState,
    () => "idle" as const,
  );
  const instrumentName = instrumentLabel(instrument);

  const [mode, setMode] = useState<TasterMode>("melody");
  const [sample, setSample] = useState<TasterSample | null>(null);
  const [phase, setPhase] = useState<TasterPhase>("idle");
  const [heard, setHeard] = useState(false);
  const [given, setGiven] = useState<string | null>(null);
  const [activeSound, setActiveSound] = useState<Sound | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  const playbackIdRef = useRef(0);
  const seedRef = useRef<number | null>(null);
  const phaseRef = useRef<TasterPhase>("idle");

  function updatePhase(next: TasterPhase): void {
    phaseRef.current = next;
    setPhase(next);
  }

  useEffect(() => {
    const stopListening = stopWhenPageIsLeft(
      () => {
        playbackIdRef.current += 1;
        player.stop();
        setActiveSound(null);
        if (phaseRef.current === "loading") {
          setSample(null);
          setHeard(false);
          updatePhase("idle");
        } else if (phaseRef.current === "playing") {
          setHeard(true);
          updatePhase("ready");
        }
      },
      { window, document },
    );

    return () => {
      stopListening();
      playbackIdRef.current += 1;
      player.stop();
    };
  }, [player]);

  function nextSeed(): number {
    if (TEST_MODE) {
      const next =
        seedRef.current === null ? sessionSeed(true) : seedRef.current + 1;
      seedRef.current = next;
      return next;
    }
    const next = sessionSeed(false);
    seedRef.current = next;
    return next;
  }

  function playSound(
    targetSample: TasterSample,
    sound: Sound,
    markHeardOnStart: boolean,
    resetToQuestion = false,
  ): void {
    const token = playbackIdRef.current + 1;
    playbackIdRef.current = token;
    const isInitialLoad =
      player.getState() === "idle" || player.getState() === "error";

    setLoadFailed(false);
    setActiveSound(sound);
    if (resetToQuestion || phaseRef.current !== "answered") {
      updatePhase(isInitialLoad ? "loading" : "playing");
    }

    const { timeline, bpm } = tasterTimeline(targetSample.question, sound);

    player
      .play(timeline, bpm)
      .then(() => {
        if (playbackIdRef.current !== token) return;
        setActiveSound(null);
        if (markHeardOnStart) setHeard(true);
        if (resetToQuestion || phaseRef.current !== "answered") {
          updatePhase("ready");
        }
      })
      .catch(() => {
        if (playbackIdRef.current !== token) return;
        setActiveSound(null);
        setLoadFailed(true);
        updatePhase(markHeardOnStart ? "idle" : "ready");
      });
  }

  function handlePlayNewSample(targetMode: TasterMode = mode): void {
    const nextSample = tasterQuestion(targetMode, nextSeed());
    setSample(nextSample);
    setHeard(false);
    setGiven(null);
    playSound(nextSample, "cadence-then-question", true, true);
  }

  function handleSwitchMode(nextMode: TasterMode): void {
    if (nextMode === mode) return;
    playbackIdRef.current += 1;
    player.stop();
    setMode(nextMode);
    setSample(null);
    updatePhase("idle");
    setHeard(false);
    setGiven(null);
    setActiveSound(null);
    setLoadFailed(false);
  }

  function handleAnswer(answer: string): void {
    if (sample === null || !heard || given !== null) return;
    playbackIdRef.current += 1;
    player.stop();
    setActiveSound(null);
    setGiven(answer);
    updatePhase("answered");
  }

  const activeVocab =
    sample?.vocabulary ??
    (mode === "melody" ? ["1", "3", "5"] : ["I", "IV", "V"]);
  const replayNoun = mode === "melody" ? "note" : "chord";
  const isCorrect =
    sample !== null && given !== null && given === sample.expected;
  const isLoading = phase === "loading" || playerState === "loading";

  const statusText = (() => {
    if (loadFailed) {
      return `The ${instrumentName} could not load. Tap Play sample to try again.`;
    }
    if (isLoading) {
      return `Loading the ${instrumentName}…`;
    }
    if (activeSound === "cadence-then-question") {
      return `Playing cadence, then ${replayNoun}…`;
    }
    if (activeSound === "cadence") {
      return "Playing cadence…";
    }
    if (activeSound === "question") {
      return `Playing ${replayNoun}…`;
    }
    if (sample === null) {
      return mode === "melody"
        ? "Hear a short cadence in a key, then name the note you hear (1, 3 or 5)."
        : "Hear a short cadence in a key, then name the chord you hear (I, IV or V).";
    }
    if (phase === "answered") {
      return null;
    }
    return mode === "melody"
      ? "Which scale degree was that note?"
      : "Which chord function was that?";
  })();

  return (
    <section
      aria-labelledby="taster-heading"
      className="mt-10 grid gap-4 rounded-xl border border-border bg-surface p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="taster-heading" className="text-lg font-semibold text-ink">
          Try a quick question
        </h2>
        <div
          role="group"
          aria-label="Sample exercise"
          className="inline-flex rounded-lg border border-border-strong bg-surface-subtle p-0.5 text-xs"
        >
          {MODE_OPTIONS.map((option) => {
            const active = option.mode === mode;
            return (
              <button
                key={option.mode}
                type="button"
                aria-pressed={active}
                onClick={() => handleSwitchMode(option.mode)}
                className={
                  active
                    ? "min-h-9 rounded-md bg-accent px-2.5 py-1.5 font-medium text-accent-ink"
                    : "min-h-9 rounded-md px-2.5 py-1.5 font-medium text-ink-secondary hover:text-ink"
                }
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      {statusText !== null && (
        <p
          aria-live="polite"
          className={`text-sm ${loadFailed ? "text-danger-ink" : "text-ink-secondary"}`}
        >
          {statusText}
        </p>
      )}

      {sample === null ? (
        <button
          type="button"
          className={primaryButton}
          disabled={isLoading}
          onClick={() => handlePlayNewSample(mode)}
        >
          {isLoading ? "Loading…" : "Play sample"}
        </button>
      ) : phase !== "answered" ? (
        <div className="grid gap-3">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              className={secondaryButton}
              disabled={!heard}
              onClick={() => playSound(sample, "cadence", false)}
            >
              Replay cadence
            </button>
            <button
              type="button"
              className={secondaryButton}
              disabled={!heard}
              onClick={() => playSound(sample, "question", false)}
            >
              Replay {replayNoun}
            </button>
          </div>

          <div
            role="group"
            aria-label="Sample answer choices"
            className="grid grid-cols-3 gap-2"
          >
            {activeVocab.map((answer) => (
              <button
                key={answer}
                type="button"
                aria-label={answerButtonLabel(answer)}
                disabled={!heard}
                onClick={() => handleAnswer(answer)}
                className="min-h-12 touch-manipulation rounded-lg bg-accent px-3 py-2 text-lg font-semibold text-accent-ink hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-40"
              >
                {formatAnswer(answer)}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="grid gap-3">
          <p
            role="status"
            className={
              isCorrect
                ? "rounded-lg border border-success-border bg-success-bg p-3 text-sm font-medium text-success-ink"
                : "rounded-lg border border-danger-border bg-danger-bg p-3 text-sm font-medium text-danger-ink"
            }
          >
            {isCorrect
              ? `All right! That was ${formatAnswer(sample.expected)} in ${sample.keyName}.`
              : `Not quite — you chose ${formatAnswer(given ?? "")}, it was ${formatAnswer(sample.expected)} in ${sample.keyName}.`}
          </p>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              className={secondaryButton}
              onClick={() => playSound(sample, "question", false)}
            >
              Play correct
            </button>
            <button
              type="button"
              className={primaryButton}
              onClick={() => handlePlayNewSample(mode)}
            >
              Try another
            </button>
          </div>

          <Link href="/practice" className={secondaryButton}>
            Start a full session
          </Link>
        </div>
      )}
    </section>
  );
}
