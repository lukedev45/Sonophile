"use client";

import { useState } from "react";
import { type MelodyLevel, SKILLS } from "@/exercises";
import { randomSeed } from "@/lib/random-seed";
import {
  cadenceTimeline,
  type DegreeNumber,
  formatPitch,
  formatScaleDegree,
  generateMelody,
  hasDefaultCadence,
  joinTimelines,
  type Key,
  type Melody,
  MELODY_GENERATOR_VERSION,
  MELODY_LIMITS,
  MELODY_PRESETS,
  type MelodyPresetName,
  melodySettings,
  melodyTimeline,
  modeDegrees,
  type Timeline,
} from "@/theory";
import {
  DEGREE_NUMBERS,
  formFromRecipe,
  type MelodyForm,
  nextSeed,
  parsePosition,
  parseSeed,
  recipeFromForm,
  toggleDegree,
} from "./melody-form";

const MELODY_LADDER_LEVELS: readonly MelodyLevel[] = (
  SKILLS.find((skill) => skill.id === "melody-major")?.levels ?? []
).filter((level): level is MelodyLevel => level.exercise === "melody");

const PRESET_NAMES: readonly MelodyPresetName[] = ["A", "B", "C"];

const MOVE_LABELS = [
  "1 (steps only)",
  "2 (up to a third)",
  "3 (up to a fourth)",
  "4 (up to a fifth)",
  "5 (up to a sixth)",
  "6 (up to a seventh)",
  "7 (up to an octave)",
];

type Props = Readonly<{
  musicalKey: Key;
  play: (label: string, build: () => Timeline) => void;
}>;

/** Generates a phrase from a seed and settings, and plays it. */
export function MelodyPanel({ musicalKey, play }: Props) {
  const [form, setForm] = useState<MelodyForm>(() =>
    formFromRecipe(MELODY_PRESETS.A),
  );
  const [lowText, setLowText] = useState(() =>
    String(MELODY_PRESETS.A.range.low),
  );
  const [highText, setHighText] = useState(() =>
    String(MELODY_PRESETS.A.range.high),
  );
  const [seed, setSeed] = useState(1);
  const [seedText, setSeedText] = useState("1");

  const applyRecipe = (recipe: Parameters<typeof formFromRecipe>[0]) => {
    const next = formFromRecipe(recipe);
    setForm(next);
    setLowText(String(next.low));
    setHighText(String(next.high));
  };

  const degreeName = (number: DegreeNumber): string => {
    const degree = modeDegrees(musicalKey.mode).find(
      (candidate) => candidate.number === number,
    );
    return degree === undefined ? String(number) : formatScaleDegree(degree);
  };

  let melody: Melody | undefined;
  let problem: string | undefined;
  try {
    melody = generateMelody(
      melodySettings(musicalKey, recipeFromForm(form)),
      seed,
    );
  } catch (error) {
    problem = error instanceof Error ? error.message : String(error);
  }

  const update = (change: Partial<MelodyForm>) =>
    setForm((current) => ({ ...current, ...change }));
  const chooseSeed = (value: number) => {
    setSeed(value);
    setSeedText(String(value));
  };
  const positionInput = (
    label: string,
    text: string,
    onText: (text: string) => void,
    onValid: (value: number) => void,
  ) => (
    <label className="flex flex-col gap-1 text-sm">
      {label}
      <input
        type="text"
        inputMode="numeric"
        className="w-24 rounded border border-border-strong bg-surface px-2 py-1 font-mono text-ink"
        value={text}
        onChange={(event) => {
          onText(event.target.value);
          const next = parsePosition(event.target.value);
          if (next !== undefined) onValid(next);
        }}
      />
    </label>
  );
  const degreeBoxes = (
    label: string,
    chosen: readonly DegreeNumber[],
    onToggle: (number: DegreeNumber) => void,
    hint?: string,
  ) => (
    <fieldset className="text-sm">
      <legend>
        {label}
        {hint === undefined ? null : (
          <span className="text-ink-muted"> {hint}</span>
        )}
      </legend>
      <div className="mt-1 flex flex-wrap gap-3">
        {DEGREE_NUMBERS.map((number) => (
          <label key={number} className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={chosen.includes(number)}
              onChange={() => onToggle(number)}
            />
            {degreeName(number)}
          </label>
        ))}
      </div>
    </fieldset>
  );

  return (
    <section className="mt-10 border-t border-border pt-6">
      <h2 className="text-xl font-semibold">Melody generator</h2>
      <p className="mt-1 text-sm text-ink-muted">
        Version {MELODY_GENERATOR_VERSION}. The same seed and settings always
        give the same phrase.
      </p>

      <div className="mt-4 flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-sm">
          Seed
          <input
            className="w-36 rounded border border-border-strong bg-surface px-2 py-1 font-mono text-ink"
            inputMode="numeric"
            value={seedText}
            onChange={(event) => {
              setSeedText(event.target.value);
              const parsed = parseSeed(event.target.value);
              if (parsed !== undefined) setSeed(parsed);
            }}
          />
        </label>
        <button
          type="button"
          className="rounded border border-border-strong bg-surface px-3 py-1 text-ink hover:bg-surface-subtle"
          onClick={() => chooseSeed(randomSeed())}
        >
          Random seed
        </button>
        <button
          type="button"
          className="rounded border border-border-strong bg-surface px-3 py-1 text-ink hover:bg-surface-subtle"
          onClick={() => chooseSeed(nextSeed(seed))}
        >
          Next seed
        </button>
        {parseSeed(seedText) === undefined && (
          <span className="text-sm text-danger-ink">
            A seed is a whole number from 0 to 2147483647.
          </span>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
        Settings:
        {PRESET_NAMES.map((name) => (
          <button
            key={name}
            type="button"
            className="rounded border border-border-strong bg-surface px-3 py-1 text-ink hover:bg-surface-subtle"
            onClick={() => applyRecipe(MELODY_PRESETS[name])}
          >
            {name}
          </button>
        ))}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
        Levels:
        {MELODY_LADDER_LEVELS.map((level, index) => (
          <button
            key={level.id}
            type="button"
            className="rounded border border-border-strong bg-surface px-3 py-1 text-ink hover:bg-surface-subtle"
            title={level.name}
            onClick={() => applyRecipe(level.melody)}
          >
            {index + 1}
          </button>
        ))}
      </div>
      <p className="mt-1 text-xs text-ink-muted">
        A level button sets the generator only. In a real question the seed also
        picks the key, and a one-note level picks its degree evenly before its
        octave.
      </p>

      <div className="mt-4 flex flex-wrap gap-4">
        <label className="flex flex-col gap-1 text-sm">
          Length
          <select
            className="rounded border border-border-strong bg-surface px-2 py-1 text-ink"
            value={form.length}
            onChange={(event) => update({ length: Number(event.target.value) })}
          >
            {Array.from({ length: MELODY_LIMITS.longest }, (_, index) => (
              <option key={index} value={index + 1}>
                {index + 1} {index === 0 ? "note" : "notes"}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Largest move (scale steps)
          <select
            className="rounded border border-border-strong bg-surface px-2 py-1 text-ink"
            value={form.maxMove}
            onChange={(event) =>
              update({ maxMove: Number(event.target.value) })
            }
          >
            {MOVE_LABELS.map((label, index) => (
              <option key={label} value={index + 1}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {positionInput("Lowest position", lowText, setLowText, (low) =>
          update({ low }),
        )}
        {positionInput("Highest position", highText, setHighText, (high) =>
          update({ high }),
        )}
        <label className="flex items-center gap-2 self-end text-sm">
          <input
            type="checkbox"
            checked={form.allowRepeats}
            onChange={(event) => update({ allowRepeats: event.target.checked })}
          />
          Allow repeated notes
        </label>
      </div>
      <p className="mt-1 text-xs text-ink-muted">
        Positions: 0 is the tonic, 7 the tonic an octave up, -1 the scale note
        below the tonic.
      </p>

      <div className="mt-4 grid gap-3">
        {degreeBoxes("Allowed degrees", form.degrees, (number) =>
          update({ degrees: toggleDegree(form.degrees, number) }),
        )}
        {degreeBoxes(
          "Start on",
          form.startDegrees,
          (number) =>
            update({ startDegrees: toggleDegree(form.startDegrees, number) }),
          "(none ticked: any)",
        )}
        {degreeBoxes(
          "End on",
          form.endDegrees,
          (number) =>
            update({ endDegrees: toggleDegree(form.endDegrees, number) }),
          "(none ticked: any)",
        )}
      </div>

      <div className="mt-6 rounded border border-border bg-surface p-4">
        {melody === undefined ? (
          <p className="text-sm text-danger-ink" role="alert">
            {problem}
          </p>
        ) : (
          <>
            <p className="font-mono text-lg">
              {melody.notes
                .map((note) => formatScaleDegree(note.degree))
                .join("  ")}
            </p>
            <p className="font-mono text-sm text-ink-muted">
              {melody.notes.map((note) => formatPitch(note.pitch)).join("  ")}
            </p>
          </>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            className="rounded bg-accent px-4 py-2 text-accent-ink hover:bg-accent-hover disabled:opacity-40"
            disabled={melody === undefined}
            onClick={() => {
              if (melody !== undefined) {
                const phrase = melody;
                play(`Phrase (seed ${seed})`, () => melodyTimeline(phrase));
              }
            }}
          >
            Play phrase
          </button>
          <button
            type="button"
            className="rounded bg-accent px-4 py-2 text-accent-ink hover:bg-accent-hover disabled:opacity-40"
            disabled={
              melody === undefined || !hasDefaultCadence(musicalKey.mode)
            }
            onClick={() => {
              if (melody !== undefined) {
                const phrase = melody;
                play(`Cadence, then phrase (seed ${seed})`, () =>
                  joinTimelines(
                    cadenceTimeline(musicalKey),
                    melodyTimeline(phrase),
                    1,
                  ),
                );
              }
            }}
          >
            Cadence, then phrase
          </button>
        </div>
      </div>
    </section>
  );
}
