import type { Chord } from "./chord";
import type { ModeName } from "./mode";
import { parseRomanNumeral } from "./roman-numeral";

// The progression that establishes each key before a question, as numerals.
// Minor uses a major V (its third is the raised 7 of harmonic minor) because
// the leading tone is what makes the tonic sound like home; a minor v does
// not pull to i. The four modal skills use short three-chord vamps highlighting
// each mode's characteristic colour chord (IV in dorian, bVII in mixolydian,
// II in lydian, bII in phrygian). Locrian, harmonic minor and melodic minor
// have no default cadence.
const DEFAULT_CADENCES: Readonly<Partial<Record<ModeName, readonly string[]>>> =
  {
    major: ["I", "IV", "V", "I"],
    minor: ["i", "iv", "V", "i"],
    dorian: ["i", "IV", "i"],
    mixolydian: ["I", "bVII", "I"],
    lydian: ["I", "II", "I"],
    phrygian: ["i", "bII", "i"],
  };

/** Whether the mode has a default key-establishing cadence or modal vamp. */
export function hasDefaultCadence(mode: ModeName): boolean {
  return DEFAULT_CADENCES[mode] !== undefined;
}

/**
 * The chords of the mode's default key-establishing cadence or vamp:
 * I IV V I in major, i iv V i in minor, i IV i in dorian, I bVII I in
 * mixolydian, I II I in lydian, i bII i in phrygian. Throws for any other mode.
 */
export function defaultCadence(mode: ModeName): readonly Chord[] {
  const numerals = DEFAULT_CADENCES[mode];
  if (numerals === undefined) {
    throw new Error(
      `No default cadence for ${mode}: only major, minor, dorian, mixolydian, lydian and phrygian have one`,
    );
  }
  return numerals.map(parseRomanNumeral);
}
