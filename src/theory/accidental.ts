import { parseError } from "./parse-error";

/**
 * Semitones a letter is raised (positive) or lowered (negative): 1 is a sharp,
 * -2 a double flat. Anything beyond a double sharp or flat is not supported,
 * so a calculation that would need one throws instead of producing it.
 */
export type Accidental = -2 | -1 | 0 | 1 | 2;

export const ACCIDENTALS: readonly Accidental[] = [-2, -1, 0, 1, 2];

// Every spelling the parser accepts. `x` is the conventional sign for a double
// sharp; output always uses `##`.
const SYMBOLS: ReadonlyMap<string, Accidental> = new Map<string, Accidental>([
  ["bb", -2],
  ["b", -1],
  ["", 0],
  ["#", 1],
  ["##", 2],
  ["x", 2],
]);

/** The characters an accidental can be made of, used to find where one ends. */
export const ACCIDENTAL_CHARACTERS = "#bx";

export function isAccidental(value: number): value is Accidental {
  return Number.isInteger(value) && value >= -2 && value <= 2;
}

/**
 * The accidental written as `symbols`, or undefined if it is not one. Shared
 * by the parsers of pitch classes, pitches and scale degrees, which each
 * report the problem in their own terms.
 */
export function accidentalFromSymbols(symbols: string): Accidental | undefined {
  return SYMBOLS.get(symbols);
}

export function parseAccidental(text: string): Accidental {
  const accidental = accidentalFromSymbols(text);
  if (accidental === undefined) {
    throw parseError(
      "accidental",
      text,
      "expected #, ##, x, b, bb, or nothing for a natural",
    );
  }
  return accidental;
}

export function formatAccidental(accidental: Accidental): string {
  return accidental > 0 ? "#".repeat(accidental) : "b".repeat(-accidental);
}
