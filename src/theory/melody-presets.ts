import type { Key } from "./key";
import type { MelodySettings } from "./melody";
import { modeDegrees } from "./mode";
import type { DegreeNumber, ScaleDegree } from "./scale-degree";

/**
 * Melody settings written with degree numbers instead of degrees, so the same
 * recipe works in every mode: degree 3 is 3 in major and b3 in minor.
 */
export type MelodyRecipe = Readonly<{
  length: number;
  degrees: readonly DegreeNumber[];
  range: Readonly<{ low: number; high: number }>;
  maxMove: number;
  startDegrees?: readonly DegreeNumber[];
  endDegrees?: readonly DegreeNumber[];
  allowRepeats?: boolean;
}>;

/**
 * The three settings Luke judges by ear in Brief 1.4:
 *
 * - A: degrees 1 to 5; 5 notes; range 0 to 7; moves up to a third; end on 1
 * - B: all degrees; 5 notes; range 0 to 7; moves up to a third; end on 1
 * - C: all degrees; 6 notes; range -3 to 7; moves up to four steps; start on
 *   1, 3 or 5; end on 1
 */
export const MELODY_PRESETS = {
  A: {
    length: 5,
    degrees: [1, 2, 3, 4, 5],
    range: { low: 0, high: 7 },
    maxMove: 2,
    endDegrees: [1],
  },
  B: {
    length: 5,
    degrees: [1, 2, 3, 4, 5, 6, 7],
    range: { low: 0, high: 7 },
    maxMove: 2,
    endDegrees: [1],
  },
  C: {
    length: 6,
    degrees: [1, 2, 3, 4, 5, 6, 7],
    range: { low: -3, high: 7 },
    maxMove: 4,
    startDegrees: [1, 3, 5],
    endDegrees: [1],
  },
} as const satisfies Readonly<Record<string, MelodyRecipe>>;

export type MelodyPresetName = keyof typeof MELODY_PRESETS;

/** A recipe's settings in a key, with each degree number taken from its mode. */
export function melodySettings(key: Key, recipe: MelodyRecipe): MelodySettings {
  const mode = modeDegrees(key.mode);
  const degrees = (numbers: readonly DegreeNumber[]): ScaleDegree[] =>
    mode.filter((degree) => numbers.includes(degree.number));
  return {
    key,
    length: recipe.length,
    degrees: degrees(recipe.degrees),
    range: recipe.range,
    maxMove: recipe.maxMove,
    startDegrees: recipe.startDegrees && degrees(recipe.startDegrees),
    endDegrees: recipe.endDegrees && degrees(recipe.endDegrees),
    allowRepeats: recipe.allowRepeats,
  };
}
