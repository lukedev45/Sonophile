import type { Chord } from "./chord";
import type { ModeName } from "./mode";
import { parseRomanNumeral } from "./roman-numeral";

// The progression that establishes each key before a question, as numerals.
// Minor uses a major V (its third is the raised 7 of harmonic minor) because
// the leading tone is what makes the tonic sound like home; a minor v does
// not pull to i. Other modes have no default yet: modal cadences are a
// Phase 3 decision.
const DEFAULT_CADENCES: Readonly<Partial<Record<ModeName, readonly string[]>>> =
  {
    major: ["I", "IV", "V", "I"],
    minor: ["i", "iv", "V", "i"],
  };

/** Whether the mode has a default key-establishing cadence. */
export function hasDefaultCadence(mode: ModeName): boolean {
  return DEFAULT_CADENCES[mode] !== undefined;
}

/**
 * The chords of the mode's default key-establishing cadence: I IV V I in
 * major, i iv V i in minor. Throws for any other mode.
 */
export function defaultCadence(mode: ModeName): readonly Chord[] {
  const numerals = DEFAULT_CADENCES[mode];
  if (numerals === undefined) {
    throw new Error(
      `No default cadence for ${mode}: only major and minor have one so far (modal cadences are a Phase 3 decision)`,
    );
  }
  return numerals.map(parseRomanNumeral);
}
