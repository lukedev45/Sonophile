import type { Key } from "./key";
import type { ProgressionSettings } from "./progression";
import { parseRomanNumeral } from "./roman-numeral";

/**
 * Progression settings written with roman numerals as text ("I", "IV", "V"),
 * so a level or preset stays plain serialisable data independent of the key.
 */
export type ProgressionRecipe = Readonly<{
  length: number;
  chords: readonly string[];
  startChords?: readonly string[];
  endChords?: readonly string[];
  allowRepeats?: boolean;
}>;

/**
 * Three progression presets for /lab and the golden tests, covering primary
 * chords, four chords with vi, and all six major/minor diatonic triads.
 */
export const PROGRESSION_PRESETS = {
  A: {
    length: 3,
    chords: ["I", "IV", "V"],
    startChords: ["I"],
  },
  B: {
    length: 4,
    chords: ["I", "IV", "V", "vi"],
    startChords: ["I"],
  },
  C: {
    length: 4,
    chords: ["I", "ii", "iii", "IV", "V", "vi"],
    startChords: ["I"],
  },
} as const satisfies Readonly<Record<string, ProgressionRecipe>>;

export type ProgressionPresetName = keyof typeof PROGRESSION_PRESETS;

/** Turns a numeral recipe into ProgressionSettings for a key. */
export function progressionSettings(
  key: Key,
  recipe: ProgressionRecipe,
): ProgressionSettings {
  return {
    key,
    length: recipe.length,
    chords: recipe.chords.map(parseRomanNumeral),
    startChords: recipe.startChords?.map(parseRomanNumeral),
    endChords: recipe.endChords?.map(parseRomanNumeral),
    allowRepeats: recipe.allowRepeats,
  };
}
