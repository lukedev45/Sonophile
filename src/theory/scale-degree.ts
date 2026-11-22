import {
  ACCIDENTAL_CHARACTERS,
  type Accidental,
  accidentalFromSymbols,
  formatAccidental,
} from "./accidental";
import type { Interval } from "./interval";
import { letterAt, naturalSemitones } from "./letter";
import { parseError } from "./parse-error";

export type DegreeNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/**
 * A note's place in a key, named relative to the major scale on the same
 * tonic, whatever the key's mode: in A minor, C is b3 (number 3, alteration
 * -1). The tonic is always 1.
 */
export type ScaleDegree = Readonly<{
  number: DegreeNumber;
  alteration: Accidental;
}>;

export function isDegreeNumber(value: number): value is DegreeNumber {
  return Number.isInteger(value) && value >= 1 && value <= 7;
}

/** Narrows a computed number to a degree number, throwing if it is not 1 to 7. */
export function toDegreeNumber(value: number): DegreeNumber {
  if (!isDegreeNumber(value)) {
    throw new RangeError(`A degree number must be 1 to 7, not ${value}`);
  }
  return value;
}

/**
 * The interval from the tonic up to the degree. The unaltered degrees are the
 * major scale, whose steps are the natural notes' distances above C because C
 * major uses only natural notes; the alteration then adds or removes
 * semitones. b1 gives a descending augmented unison, which lowers the tonic.
 */
export function degreeInterval(degree: ScaleDegree): Interval {
  const steps = degree.number - 1;
  return {
    steps,
    semitones: naturalSemitones(letterAt(steps)) + degree.alteration,
  };
}

export function parseScaleDegree(text: string): ScaleDegree {
  let end = 0;
  while (
    end < text.length &&
    ACCIDENTAL_CHARACTERS.includes(text.charAt(end))
  ) {
    end += 1;
  }
  const symbols = text.slice(0, end);
  const alteration = accidentalFromSymbols(symbols);
  if (alteration === undefined) {
    throw parseError(
      "scale degree",
      text,
      `${JSON.stringify(symbols)} is not an accidental; use #, ##, x, b or bb`,
    );
  }

  const digit = text.slice(end);
  const number = /^[0-9]$/.test(digit) ? Number(digit) : Number.NaN;
  if (!isDegreeNumber(number)) {
    throw parseError(
      "scale degree",
      text,
      "expected an optional accidental then a number from 1 to 7, as in b3 or #4",
    );
  }
  return { number, alteration };
}

export function formatScaleDegree(degree: ScaleDegree): string {
  return formatAccidental(degree.alteration) + String(degree.number);
}
