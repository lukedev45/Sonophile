"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  createTonePlayer,
  type InstrumentId,
  instrumentLabel,
  type PlayerState,
} from "@/audio";
import {
  type Accidental,
  cadenceTimeline,
  chordTimeline,
  diatonicTriads,
  formatKey,
  formatRomanNumeral,
  hasDefaultCadence,
  type Key,
  type Letter,
  LETTERS,
  MODE_NAMES,
  type ModeName,
  scaleTimeline,
  type Timeline,
} from "@/theory";
import { stopWhenPageIsLeft } from "../stop-on-leave";
import { describeTimeline } from "./describe-timeline";
import { DeterminismCheck } from "./determinism-check";
import { MelodyPanel } from "./melody-panel";
import { ProgressionPanel } from "./progression-panel";

const ACCIDENTAL_OPTIONS: ReadonlyArray<{ value: Accidental; label: string }> =
  [
    { value: -1, label: "flat (b)" },
    { value: 0, label: "natural" },
    { value: 1, label: "sharp (#)" },
  ];

function statusMessage(state: PlayerState, instrumentName: string): string {
  switch (state) {
    case "idle":
      return `Tap any button to load the ${instrumentName}.`;
    case "loading":
      return `Loading the ${instrumentName}…`;
    case "ready":
      return "Ready.";
    case "playing":
      return "Playing.";
    case "error":
      return `The ${instrumentName} could not load. Tap a button to try again.`;
  }
}

const MIN_BPM = 60;
const MAX_BPM = 140;

/**
 * A page for hearing the theory module work: pick a key and tempo, then play
 * its cadence, its scale or any of its diatonic triads.
 */
export function Lab({ instrument }: Readonly<{ instrument: InstrumentId }>) {
  // Creating the player loads nothing: Tone.js and the samples are fetched on
  // the first tap, as browsers require for audio.
  const [player] = useState(() => createTonePlayer(instrument));
  const instrumentName = instrumentLabel(instrument);
  const state = useSyncExternalStore(
    player.subscribe,
    player.getState,
    () => "idle" as const,
  );

  useEffect(() => {
    const stopListening = stopWhenPageIsLeft(() => player.stop(), {
      window,
      document,
    });
    return () => {
      stopListening();
      player.stop();
    };
  }, [player]);

  const [letter, setLetter] = useState<Letter>("C");
  const [accidental, setAccidental] = useState<Accidental>(0);
  const [mode, setMode] = useState<ModeName>("major");
  const [bpm, setBpm] = useState(90);
  const [nowPlaying, setNowPlaying] = useState<{
    label: string;
    lines: string[];
  }>();
  const [problem, setProblem] = useState<string>();

  const key: Key = { tonic: { letter, accidental }, mode };
  const keyName = formatKey(key);

  function play(label: string, build: () => Timeline): void {
    setProblem(undefined);
    let timeline: Timeline;
    try {
      timeline = build();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
      return;
    }
    setNowPlaying({
      label: `${label} in ${keyName}`,
      lines: describeTimeline(timeline),
    });
    player.play(timeline, bpm).catch((error: unknown) => {
      setProblem(error instanceof Error ? error.message : String(error));
    });
  }

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto max-w-2xl px-6 py-12"
    >
      <h1 className="text-3xl font-bold">Lab</h1>
      <p className="mt-2 text-sm text-ink-muted">
        Hear the theory module work. Not linked from anywhere.
      </p>

      <section className="mt-8 grid gap-4 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-sm">
          Tonic
          <select
            className="rounded border border-border-strong bg-surface px-2 py-1 text-ink"
            value={letter}
            onChange={(event) => {
              const next = LETTERS.find(
                (value) => value === event.target.value,
              );
              if (next !== undefined) setLetter(next);
            }}
          >
            {LETTERS.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Accidental
          <select
            className="rounded border border-border-strong bg-surface px-2 py-1 text-ink"
            value={accidental}
            onChange={(event) => {
              const next = ACCIDENTAL_OPTIONS.find(
                (option) => String(option.value) === event.target.value,
              );
              if (next !== undefined) setAccidental(next.value);
            }}
          >
            {ACCIDENTAL_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Mode
          <select
            className="rounded border border-border-strong bg-surface px-2 py-1 text-ink"
            value={mode}
            onChange={(event) => {
              const next = MODE_NAMES.find(
                (value) => value === event.target.value,
              );
              if (next !== undefined) setMode(next);
            }}
          >
            {MODE_NAMES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
      </section>

      <label className="mt-4 flex items-center gap-3 text-sm">
        Tempo
        <input
          type="range"
          min={MIN_BPM}
          max={MAX_BPM}
          value={bpm}
          onChange={(event) => setBpm(Number(event.target.value))}
        />
        <span className="tabular-nums">{bpm} bpm</span>
      </label>

      <h2 className="mt-8 text-xl font-semibold">{keyName}</h2>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          className="rounded bg-accent px-4 py-2 text-accent-ink hover:bg-accent-hover disabled:opacity-40"
          disabled={!hasDefaultCadence(mode)}
          title={
            hasDefaultCadence(mode)
              ? undefined
              : "No default cadence for this mode"
          }
          onClick={() => play("Cadence", () => cadenceTimeline(key))}
        >
          Cadence
        </button>
        <button
          type="button"
          className="rounded bg-accent px-4 py-2 text-accent-ink hover:bg-accent-hover"
          onClick={() => play("Scale", () => scaleTimeline(key))}
        >
          Scale
        </button>
        <button
          type="button"
          className="rounded border border-border-strong bg-surface px-4 py-2 text-ink hover:bg-surface-subtle"
          onClick={() => player.stop()}
        >
          Stop
        </button>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {diatonicTriads(mode).map((chord) => {
          const numeral = formatRomanNumeral(chord);
          return (
            <button
              key={numeral}
              type="button"
              className="min-w-14 rounded border border-border-strong bg-surface px-3 py-2 font-serif text-ink hover:bg-surface-subtle"
              onClick={() => play(numeral, () => chordTimeline(key, chord))}
            >
              {numeral}
            </button>
          );
        })}
      </div>

      <p className="mt-6 text-sm" aria-live="polite">
        {statusMessage(state, instrumentName)}
      </p>
      {problem !== undefined && (
        <p className="mt-2 text-sm text-danger-ink" role="alert">
          {problem}
        </p>
      )}
      {nowPlaying !== undefined && (
        <section className="mt-4">
          <h3 className="font-semibold">{nowPlaying.label}</h3>
          <ol className="mt-2 font-mono text-sm">
            {nowPlaying.lines.map((line, index) => (
              <li key={index}>{line}</li>
            ))}
          </ol>
        </section>
      )}

      <MelodyPanel musicalKey={key} play={play} />
      <ProgressionPanel key={mode} musicalKey={key} play={play} />
      <DeterminismCheck />
    </main>
  );
}
