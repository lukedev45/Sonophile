import { parseKey } from "./key";
import {
  generateProgression,
  type Progression,
  PROGRESSION_GENERATOR_VERSION,
} from "./progression";
import {
  PROGRESSION_PRESETS,
  type ProgressionPresetName,
  progressionSettings,
} from "./progression-presets";
import { formatRomanNumeral } from "./roman-numeral";

/** A progression as text: each chord's canonical roman numeral, "I IV V I". */
export function describeProgression(progression: Progression): string {
  return progression.chords.map(formatRomanNumeral).join(" ");
}

export type ProgressionGolden = Readonly<{
  key: string;
  preset: ProgressionPresetName;
  seed: number;
  expected: string;
}>;

/**
 * The exact output of progression generator version 1 for fixed seeds. Shared
 * by the tests (in Node) and the lab's determinism self-check (in each
 * browser), so both prove the same thing: these inputs give these progressions
 * everywhere.
 *
 * Never edit an expected progression to make a test pass. If the generator's
 * output changes on purpose, bump PROGRESSION_GENERATOR_VERSION, regenerate
 * these and say so in the pull request.
 */
export const PROGRESSION_GOLDENS_VERSION = 1;

export const PROGRESSION_GOLDENS: readonly ProgressionGolden[] = [
  { key: "C major", preset: "A", seed: 0, expected: "I IV V" },
  { key: "C major", preset: "A", seed: 1, expected: "I V IV" },
  { key: "C major", preset: "A", seed: 2, expected: "I V I" },
  { key: "Eb major", preset: "B", seed: 1, expected: "I V vi I" },
  { key: "Eb major", preset: "B", seed: 2, expected: "I vi I V" },
  { key: "F# major", preset: "C", seed: 1, expected: "I V IV ii" },
  { key: "Bb major", preset: "C", seed: 2, expected: "I vi ii iii" },
  { key: "F# major", preset: "C", seed: 2147483647, expected: "I vi V I" },
];

export type ProgressionGoldenResult = ProgressionGolden &
  Readonly<{ name: string; actual: string; pass: boolean }>;

/** Generates every golden case and compares it with the locked progression. */
export function checkProgressionGoldens(): readonly ProgressionGoldenResult[] {
  return PROGRESSION_GOLDENS.map((golden) => {
    const settings = progressionSettings(
      parseKey(golden.key),
      PROGRESSION_PRESETS[golden.preset],
    );
    const actual = describeProgression(
      generateProgression(settings, golden.seed),
    );
    return {
      ...golden,
      name: `${golden.key}, progression ${golden.preset}, seed ${golden.seed}`,
      actual,
      pass:
        PROGRESSION_GOLDENS_VERSION === PROGRESSION_GENERATOR_VERSION &&
        actual === golden.expected,
    };
  });
}
