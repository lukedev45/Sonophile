"use client";

import { useState } from "react";
import { type HarmonyLevel, SKILLS } from "@/exercises";
import { randomSeed } from "@/lib/random-seed";
import {
  cadenceTimeline,
  chordTones,
  diatonicTriads,
  formatPitchClass,
  formatRomanNumeral,
  generateProgression,
  hasDefaultCadence,
  joinTimelines,
  type Key,
  type Progression,
  PROGRESSION_GENERATOR_VERSION,
  PROGRESSION_LIMITS,
  PROGRESSION_PRESETS,
  type ProgressionPresetName,
  progressionSettings,
  progressionTimeline,
  type Timeline,
} from "@/theory";
import { nextSeed, parseSeed } from "./melody-form";
import {
  defaultProgressionForm,
  formFromProgressionRecipe,
  type ProgressionForm,
  recipeFromProgressionForm,
  toggleNumeral,
} from "./progression-form";

const HARMONY_LADDER_LEVELS: readonly HarmonyLevel[] = (
  SKILLS.find((skill) => skill.id === "harmony-major")?.levels ?? []
).filter((level): level is HarmonyLevel => level.exercise === "harmony");

const PRESET_NAMES: readonly ProgressionPresetName[] = ["A", "B", "C"];

function displayNumeral(numeral: string): string {
  return numeral.replace(/^b+/, (flats) => "♭".repeat(flats.length));
}

type Props = Readonly<{
  musicalKey: Key;
  play: (label: string, build: () => Timeline) => void;
}>;

/** Generates a chord progression from a seed and settings, and plays it. */
export function ProgressionPanel({ musicalKey, play }: Props) {
  const modeNumerals = diatonicTriads(musicalKey.mode).map(formatRomanNumeral);
  const [form, setForm] = useState<ProgressionForm>(() =>
    defaultProgressionForm(musicalKey.mode),
  );
  const [seed, setSeed] = useState(1);
  const [seedText, setSeedText] = useState("1");

  let progression: Progression | undefined;
  let problem: string | undefined;
  try {
    progression = generateProgression(
      progressionSettings(musicalKey, recipeFromProgressionForm(form)),
      seed,
    );
  } catch (error) {
    problem = error instanceof Error ? error.message : String(error);
  }

  const update = (change: Partial<ProgressionForm>) =>
    setForm((current) => ({ ...current, ...change }));
  const chooseSeed = (value: number) => {
    setSeed(value);
    setSeedText(String(value));
  };

  const numeralBoxes = (
    label: string,
    chosen: readonly string[],
    onToggle: (numeral: string) => void,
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
        {modeNumerals.map((numeral) => (
          <label key={numeral} className="flex items-center gap-1 font-serif">
            <input
              type="checkbox"
              checked={chosen.includes(numeral)}
              onChange={() => onToggle(numeral)}
            />
            {displayNumeral(numeral)}
          </label>
        ))}
      </div>
    </fieldset>
  );

  return (
    <section className="mt-10 border-t border-border pt-6">
      <h2 className="text-xl font-semibold">Progression generator</h2>
      <p className="mt-1 text-sm text-ink-muted">
        Version {PROGRESSION_GENERATOR_VERSION}. The same seed and settings
        always give the same progression.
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

      {musicalKey.mode === "major" && (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
            Settings:
            {PRESET_NAMES.map((name) => (
              <button
                key={name}
                type="button"
                className="rounded border border-border-strong bg-surface px-3 py-1 text-ink hover:bg-surface-subtle"
                onClick={() =>
                  setForm(formFromProgressionRecipe(PROGRESSION_PRESETS[name]))
                }
              >
                {name}
              </button>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            Levels:
            {HARMONY_LADDER_LEVELS.map((level, index) => (
              <button
                key={level.id}
                type="button"
                className="rounded border border-border-strong bg-surface px-3 py-1 text-ink hover:bg-surface-subtle"
                title={level.name}
                onClick={() =>
                  setForm(formFromProgressionRecipe(level.progression))
                }
              >
                {index + 1}
              </button>
            ))}
          </div>
          <p className="mt-1 text-xs text-ink-muted">
            A level button sets the generator only. In a real question the seed
            also picks the key.
          </p>
        </>
      )}

      <div className="mt-4 flex flex-wrap gap-4">
        <label className="flex flex-col gap-1 text-sm">
          Length
          <select
            className="rounded border border-border-strong bg-surface px-2 py-1 text-ink"
            value={form.length}
            onChange={(event) => update({ length: Number(event.target.value) })}
          >
            {Array.from({ length: PROGRESSION_LIMITS.longest }, (_, index) => (
              <option key={index} value={index + 1}>
                {index + 1} {index === 0 ? "chord" : "chords"}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 self-end text-sm">
          <input
            type="checkbox"
            checked={form.allowRepeats}
            onChange={(event) => update({ allowRepeats: event.target.checked })}
          />
          Allow repeated chords
        </label>
      </div>

      <div className="mt-4 grid gap-3">
        {numeralBoxes("Allowed chords", form.chords, (numeral) =>
          update({ chords: toggleNumeral(form.chords, numeral, modeNumerals) }),
        )}
        {numeralBoxes(
          "Start on",
          form.startChords,
          (numeral) =>
            update({
              startChords: toggleNumeral(
                form.startChords,
                numeral,
                modeNumerals,
              ),
            }),
          "(none ticked: any)",
        )}
        {numeralBoxes(
          "End on",
          form.endChords,
          (numeral) =>
            update({
              endChords: toggleNumeral(form.endChords, numeral, modeNumerals),
            }),
          "(none ticked: any)",
        )}
      </div>

      <div className="mt-6 rounded border border-border bg-surface p-4">
        {progression === undefined ? (
          <p className="text-sm text-danger-ink" role="alert">
            {problem}
          </p>
        ) : (
          <>
            <p className="font-serif text-lg">
              {progression.chords
                .map((chord) => displayNumeral(formatRomanNumeral(chord)))
                .join("  ")}
            </p>
            <p className="font-mono text-sm text-ink-muted">
              {progression.chords
                .map((chord) =>
                  chordTones(musicalKey, chord).map(formatPitchClass).join("-"),
                )
                .join("  ")}
            </p>
          </>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            className="rounded bg-accent px-4 py-2 text-accent-ink hover:bg-accent-hover disabled:opacity-40"
            disabled={progression === undefined}
            onClick={() => {
              if (progression !== undefined) {
                const chords = progression.chords;
                play(`Progression (seed ${seed})`, () =>
                  progressionTimeline(musicalKey, chords),
                );
              }
            }}
          >
            Play progression
          </button>
          <button
            type="button"
            className="rounded bg-accent px-4 py-2 text-accent-ink hover:bg-accent-hover disabled:opacity-40"
            disabled={
              progression === undefined || !hasDefaultCadence(musicalKey.mode)
            }
            onClick={() => {
              if (progression !== undefined) {
                const chords = progression.chords;
                play(`Cadence, then progression (seed ${seed})`, () =>
                  joinTimelines(
                    cadenceTimeline(musicalKey),
                    progressionTimeline(musicalKey, chords),
                    1,
                  ),
                );
              }
            }}
          >
            Cadence, then progression
          </button>
        </div>
      </div>
    </section>
  );
}
