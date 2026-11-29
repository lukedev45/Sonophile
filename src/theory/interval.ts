import { isAccidental } from "./accidental";
import { letterAt, letterIndex, naturalSemitones } from "./letter";
import { parseError } from "./parse-error";
import { formatPitch, midiNumber, type Pitch, staffPosition } from "./pitch";
import { formatPitchClass, type PitchClass } from "./pitch-class";

/**
 * The distance from one spelled note to another, as two integers:
 *
 * - `steps`: how many letters it spans (C up to E is 2, a third)
 * - `semitones`: how far it moves in sound (C up to E is 4)
 *
 * Both are negative for a descending interval. Quality and number (`M3`) are
 * derived from the pair, never stored. Keeping letters and sound separate is
 * what keeps spelling right: C# up a major third is E#, not F, because the
 * result must be 2 letters and 4 semitones above C#.
 *
 * When the letter does not change (C to C#) the steps are 0, so the direction
 * comes from the semitones: C# down to C is a descending augmented unison.
 */
export type Interval = Readonly<{
  steps: number;
  semitones: number;
}>;

/** Doubly diminished to doubly augmented. Anything beyond is rejected. */
export type IntervalQuality = "dd" | "d" | "m" | "P" | "M" | "A" | "AA";

export type IntervalDescription = Readonly<{
  descending: boolean;
  /** 1 for a unison, 3 for a third, 9 for a ninth. */
  number: number;
  quality: IntervalQuality;
}>;

// How far each quality is from the perfect or major interval, in semitones.
// Unisons, fourths and fifths (and their compounds) are perfect; the rest are
// major or minor.
const PERFECT_QUALITIES: ReadonlyMap<number, IntervalQuality> = new Map<
  number,
  IntervalQuality
>([
  [-2, "dd"],
  [-1, "d"],
  [0, "P"],
  [1, "A"],
  [2, "AA"],
]);
const MAJOR_QUALITIES: ReadonlyMap<number, IntervalQuality> = new Map<
  number,
  IntervalQuality
>([
  [-3, "dd"],
  [-2, "d"],
  [-1, "m"],
  [0, "M"],
  [1, "A"],
  [2, "AA"],
]);
const PERFECT_OFFSETS = invert(PERFECT_QUALITIES);
const MAJOR_OFFSETS = invert(MAJOR_QUALITIES);
const QUALITIES: readonly string[] = ["dd", "d", "m", "P", "M", "A", "AA"];

// Keeps majorSemitones(number - 1) + offset within Number.MAX_SAFE_INTEGER so
// parsed intervals never lose integer precision.
const MAX_INTERVAL_NUMBER = Math.floor((Number.MAX_SAFE_INTEGER - 13) / 12) * 7;

function invert(
  qualities: ReadonlyMap<number, IntervalQuality>,
): ReadonlyMap<string, number> {
  return new Map([...qualities].map(([offset, quality]) => [quality, offset]));
}

/** Simple sizes 0 (unison), 3 (fourth) and 4 (fifth) are the perfect ones. */
function isPerfect(simpleSteps: number): boolean {
  return simpleSteps === 0 || simpleSteps === 3 || simpleSteps === 4;
}

// Semitones in the major or perfect simple interval of 0..6 letter steps.
// These are the natural notes' distances above C, since C major uses only
// natural notes.
const MAJOR_STEP_SEMITONES: readonly number[] = [0, 2, 4, 5, 7, 9, 11];

/**
 * Semitones in the major or perfect interval of `steps` letters. Every
 * further 7 steps adds an octave of 12.
 */
function majorSemitones(steps: number): number {
  const simpleSteps = steps % 7;
  const base = MAJOR_STEP_SEMITONES[simpleSteps];
  if (base === undefined) {
    throw new RangeError(
      `An interval's letter steps must be an integer, not ${steps}`,
    );
  }
  return base + ((steps - simpleSteps) / 7) * 12;
}

function checkInterval(interval: Interval): void {
  const descending =
    interval.steps < 0 || (interval.steps === 0 && interval.semitones < 0);
  const steps = descending ? 0 - interval.steps : interval.steps;
  const semitones = descending ? 0 - interval.semitones : interval.semitones;
  const offset = semitones - majorSemitones(steps);
  const minOffset = isPerfect(steps % 7) ? -2 : -3;
  if (!Number.isInteger(offset) || offset < minOffset || offset > 2) {
    throw new RangeError(
      `An interval of ${steps} letter steps and ${semitones} semitones is ` +
        `beyond doubly ${offset > 0 ? "augmented" : "diminished"}`,
    );
  }
}

/**
 * Direction, number and quality of an interval. Throws a RangeError if it is
 * beyond doubly augmented or diminished, which also makes this the check that
 * an interval is valid.
 */
export function describeInterval(interval: Interval): IntervalDescription {
  const descending =
    interval.steps < 0 || (interval.steps === 0 && interval.semitones < 0);
  // Size ignoring direction. `0 - x` rather than `-x`, so 0 stays 0 and never
  // becomes -0.
  const steps = descending ? 0 - interval.steps : interval.steps;
  const semitones = descending ? 0 - interval.semitones : interval.semitones;

  const offset = semitones - majorSemitones(steps);
  const quality = (
    isPerfect(steps % 7) ? PERFECT_QUALITIES : MAJOR_QUALITIES
  ).get(offset);
  if (quality === undefined) {
    throw new RangeError(
      `An interval of ${steps} letter steps and ${semitones} semitones is ` +
        `beyond doubly ${offset > 0 ? "augmented" : "diminished"}`,
    );
  }
  return { descending, number: steps + 1, quality };
}

/**
 * Builds an interval from letter steps and semitones, throwing a RangeError if
 * it is beyond doubly augmented or diminished.
 */
export function makeInterval(steps: number, semitones: number): Interval {
  const interval = { steps, semitones };
  checkInterval(interval);
  return interval;
}

/** The interval from the first pitch to the second: C4 to E4 is M3. */
export function intervalBetween(from: Pitch, to: Pitch): Interval {
  return makeInterval(
    staffPosition(to) - staffPosition(from),
    midiNumber(to) - midiNumber(from),
  );
}

// Moves the letter by the interval's steps, then works out the accidental
// that makes the sound move by its semitones. The accidental may be out of
// range here; the callers check it and report the problem in their own terms.
function shift(
  pitch: Pitch,
  interval: Interval,
): { letter: Pitch["letter"]; accidental: number; octave: number } {
  checkInterval(interval);
  const position = staffPosition(pitch) + interval.steps;
  const letter = letterAt(position);
  const octave = (position - letterIndex(letter)) / 7;
  const natural = (octave + 1) * 12 + naturalSemitones(letter);
  const accidental = midiNumber(pitch) + interval.semitones - natural;
  return { letter, accidental, octave };
}

function unspellable(
  from: string,
  interval: Interval,
  letter: string,
  accidental: number,
): RangeError {
  return new RangeError(
    `${from} moved by ${formatInterval(interval)} would be ${letter} with an ` +
      `accidental of ${accidental} semitones; only up to a double sharp or ` +
      `double flat can be spelled`,
  );
}

/**
 * Transposes a pitch by an interval, keeping the spelling: C#4 up a major
 * third is E#4. Throws a RangeError if the result would need more than a
 * double sharp or flat.
 */
export function transposePitch(pitch: Pitch, interval: Interval): Pitch {
  const { letter, accidental, octave } = shift(pitch, interval);
  if (!isAccidental(accidental)) {
    throw unspellable(formatPitch(pitch), interval, letter, accidental);
  }
  return { letter, accidental, octave };
}

/** As transposePitch, for a pitch class: C# up a major third is E#. */
export function transposePitchClass(
  pitchClass: PitchClass,
  interval: Interval,
): PitchClass {
  // The spelling of the result does not depend on the octave, so any will do.
  const { letter, accidental } = shift({ ...pitchClass, octave: 4 }, interval);
  if (!isAccidental(accidental)) {
    throw unspellable(
      formatPitchClass(pitchClass),
      interval,
      letter,
      accidental,
    );
  }
  return { letter, accidental };
}

/** The same interval in the other direction: M3 becomes -M3. */
export function negateInterval(interval: Interval): Interval {
  return { steps: 0 - interval.steps, semitones: 0 - interval.semitones };
}

/**
 * The interval that adds to this one to make an octave: M3 and m6, A4 and d5,
 * P1 and P8. A compound interval is reduced to its simple part first, so M9
 * inverts to m7. The direction is kept, with one exception: an augmented
 * octave is wider than an octave, so what adds to it to make one goes the
 * other way. A8 inverts to -A1, the interval other conventions call a
 * diminished unison; here a unison's direction follows its semitones.
 */
export function invertInterval(interval: Interval): Interval {
  const { descending } = describeInterval(interval);
  const steps = descending ? 0 - interval.steps : interval.steps;
  const semitones = descending ? 0 - interval.semitones : interval.semitones;

  // The octave counts as simple, so P8 inverts to P1, not to another octave.
  const simpleSteps = steps > 0 && steps % 7 === 0 ? 7 : steps % 7;
  const simpleSemitones = semitones - ((steps - simpleSteps) / 7) * 12;
  const inverted = {
    steps: 7 - simpleSteps,
    semitones: 12 - simpleSemitones,
  };
  return descending ? negateInterval(inverted) : inverted;
}

export function parseInterval(text: string): Interval {
  const descending = text.startsWith("-");
  const body = descending ? text.slice(1) : text;
  // The quality is everything before the first digit; the rest must be the
  // number, so trailing junk ("M3x") fails the number check below.
  const quality = body.replace(/[0-9][\s\S]*$/, "");
  const digits = body.slice(quality.length);

  if (!QUALITIES.includes(quality)) {
    throw parseError(
      "interval",
      text,
      `expected a quality (dd, d, m, P, M, A or AA) then a number, as in M3 or -P5, but the quality is ${JSON.stringify(quality)}`,
    );
  }
  if (!/^[1-9][0-9]*$/.test(digits)) {
    throw parseError(
      "interval",
      text,
      "expected a number from 1 up after the quality, as in M3",
    );
  }
  const number = Number(digits);
  if (number > MAX_INTERVAL_NUMBER) {
    throw parseError("interval", text, "the number is too large");
  }

  const steps = number - 1;
  const perfect = isPerfect(steps % 7);
  const offset = (perfect ? PERFECT_OFFSETS : MAJOR_OFFSETS).get(quality);
  if (offset === undefined) {
    throw parseError(
      "interval",
      text,
      perfect
        ? `a ${number} is perfect, diminished or augmented, never major or minor`
        : `a ${number} is major, minor, diminished or augmented, never perfect`,
    );
  }
  if (steps === 0 && offset < 0) {
    throw parseError(
      "interval",
      text,
      "a unison cannot be diminished; a note lowered without changing its letter is a descending augmented unison, -A1",
    );
  }
  if (steps === 0 && offset === 0 && descending) {
    throw parseError("interval", text, "a perfect unison has no direction");
  }

  const semitones = majorSemitones(steps) + offset;
  return descending
    ? { steps: 0 - steps, semitones: 0 - semitones }
    : { steps, semitones };
}

export function formatInterval(interval: Interval): string {
  const { descending, number, quality } = describeInterval(interval);
  return `${descending ? "-" : ""}${quality}${number}`;
}
