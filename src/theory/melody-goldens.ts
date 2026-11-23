import { parseKey } from "./key";
import {
  generateMelody,
  type Melody,
  MELODY_GENERATOR_VERSION,
} from "./melody";
import {
  MELODY_PRESETS,
  type MelodyPresetName,
  melodySettings,
} from "./melody-presets";
import { formatPitch } from "./pitch";
import { formatScaleDegree } from "./scale-degree";

/** A phrase as text: each note's degree and spelled pitch, "1:C4 3:E4 ...". */
export function describeMelody(melody: Melody): string {
  return melody.notes
    .map(
      (note) => `${formatScaleDegree(note.degree)}:${formatPitch(note.pitch)}`,
    )
    .join(" ");
}

export type MelodyGolden = Readonly<{
  key: string;
  preset: MelodyPresetName;
  seed: number;
  expected: string;
}>;

/**
 * The exact output of generator version 1 for fixed seeds. Shared by the tests
 * (in Node) and the lab's determinism self-check (in each browser), so both
 * prove the same thing: these inputs give these phrases everywhere.
 *
 * Never edit an expected phrase to make a test pass. If the generator's output
 * changes on purpose, bump MELODY_GENERATOR_VERSION, regenerate these and say
 * so in the pull request.
 */
export const MELODY_GOLDENS_VERSION = 1;

export const MELODY_GOLDENS: readonly MelodyGolden[] = [
  {
    key: "C major",
    preset: "A",
    seed: 1,
    expected: "2:D4 3:E4 4:F4 3:E4 1:C4",
  },
  {
    key: "C major",
    preset: "A",
    seed: 2,
    expected: "4:F4 5:G4 4:F4 3:E4 1:C4",
  },
  {
    key: "C major",
    preset: "A",
    seed: 3,
    expected: "3:E4 4:F4 5:G4 3:E4 1:C4",
  },
  {
    key: "C major",
    preset: "B",
    seed: 1,
    expected: "3:E4 4:F4 5:G4 6:A4 1:C5",
  },
  {
    key: "C major",
    preset: "C",
    seed: 1,
    expected: "1:C4 2:D4 3:E4 2:D4 3:E4 1:C4",
  },
  {
    key: "C major",
    preset: "C",
    seed: 2,
    expected: "5:G4 7:B4 6:A4 5:G4 6:A4 1:C5",
  },
  {
    key: "C major",
    preset: "C",
    seed: 3,
    expected: "3:E4 4:F4 5:G4 7:B4 6:A4 1:C5",
  },
  {
    key: "A minor",
    preset: "C",
    seed: 4,
    expected: "b3:C4 2:B3 4:D4 5:E4 b6:F4 1:A4",
  },
  {
    key: "B major",
    preset: "C",
    seed: 5,
    expected: "5:F#4 6:G#4 7:A#4 5:F#4 4:E4 1:B3",
  },
  {
    key: "D harmonic minor",
    preset: "B",
    seed: 6,
    expected: "5:A4 4:G4 5:A4 b3:F4 1:D4",
  },
  {
    key: "F# major",
    preset: "A",
    seed: 2147483647,
    expected: "4:B4 5:C#5 4:B4 2:G#4 1:F#4",
  },
];

export type MelodyGoldenResult = MelodyGolden &
  Readonly<{ name: string; actual: string; pass: boolean }>;

/** Generates every golden case and compares it with the locked phrase. */
export function checkMelodyGoldens(): readonly MelodyGoldenResult[] {
  return MELODY_GOLDENS.map((golden) => {
    const settings = melodySettings(
      parseKey(golden.key),
      MELODY_PRESETS[golden.preset],
    );
    const actual = describeMelody(generateMelody(settings, golden.seed));
    return {
      ...golden,
      name: `${golden.key}, setting ${golden.preset}, seed ${golden.seed}`,
      actual,
      pass:
        MELODY_GOLDENS_VERSION === MELODY_GENERATOR_VERSION &&
        actual === golden.expected,
    };
  });
}
