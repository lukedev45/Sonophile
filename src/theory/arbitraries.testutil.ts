// Generators and helpers shared by the src/theory tests. Not part of the
// module: excluded from coverage, and allowed to import fast-check.
//
// The interval generator deliberately does not use interval.ts. It builds
// intervals from its own table, so the property tests check interval.ts
// against an independent description of what a valid interval is.

import fc from "fast-check";
import { ACCIDENTALS } from "./accidental";
import type { Interval } from "./interval";
import { LETTERS } from "./letter";
import type { Pitch } from "./pitch";
import type { PitchClass } from "./pitch-class";

/** Runs for each fast-check property. Every property here is cheap. */
export const PROPERTY_RUNS = { numRuns: 2000 } as const;

/** All 35 spellable pitch classes, from Cbb to B##. */
export const ALL_PITCH_CLASSES: readonly PitchClass[] = LETTERS.flatMap(
  (letter) => ACCIDENTALS.map((accidental) => ({ letter, accidental })),
);

/** Pitch classes with at most one sharp or flat: the 21 everyday tonics. */
export const SINGLE_ACCIDENTAL_PITCH_CLASSES: readonly PitchClass[] =
  ALL_PITCH_CLASSES.filter(
    (pitchClass) => Math.abs(pitchClass.accidental) <= 1,
  );

export const pitchClassArbitrary: fc.Arbitrary<PitchClass> = fc.constantFrom(
  ...ALL_PITCH_CLASSES,
);

/** Pitches over a range wider than any instrument, negative octaves included. */
export const pitchArbitrary: fc.Arbitrary<Pitch> = fc.record({
  letter: fc.constantFrom(...LETTERS),
  accidental: fc.constantFrom(...ACCIDENTALS),
  octave: fc.integer({ min: -2, max: 10 }),
});

const MAJOR_SCALE_SEMITONES = [0, 2, 4, 5, 7, 9, 11] as const;

function majorScaleSemitones(simpleSteps: number): number {
  const semitones = MAJOR_SCALE_SEMITONES[simpleSteps];
  if (semitones === undefined) {
    throw new Error(`No major scale step ${simpleSteps}`);
  }
  return semitones;
}

/**
 * Valid intervals up to `maxSteps` letter steps in either direction, every
 * quality from doubly diminished to doubly augmented. A unison is never
 * diminished (lowering a note without changing its letter is a descending
 * augmented unison) and a perfect unison has no direction.
 */
export function intervalArbitrary(maxSteps = 21): fc.Arbitrary<Interval> {
  return fc
    .integer({ min: 0, max: maxSteps })
    .chain((size) => {
      const simple = size % 7;
      const offsets =
        size === 0
          ? [0, 1, 2]
          : simple === 0 || simple === 3 || simple === 4
            ? [-2, -1, 0, 1, 2]
            : [-3, -2, -1, 0, 1, 2];
      return fc.tuple(
        fc.constant(size),
        fc.constantFrom(...offsets),
        fc.boolean(),
      );
    })
    .map(([size, offset, descending]) => {
      const simple = size % 7;
      const semitones =
        majorScaleSemitones(simple) + ((size - simple) / 7) * 12 + offset;
      const down = descending && !(size === 0 && offset === 0);
      return down
        ? { steps: 0 - size, semitones: 0 - semitones }
        : { steps: size, semitones };
    });
}

/**
 * The result of `calculate`, or undefined if it threw a RangeError because the
 * answer could not be spelled. Any other error is a bug and is rethrown.
 */
export function unlessUnspellable<T>(calculate: () => T): T | undefined {
  try {
    return calculate();
  } catch (error) {
    if (error instanceof RangeError) {
      return undefined;
    }
    throw error;
  }
}

/** The 15 major and 15 minor key signatures, Cb major to C# major and Ab minor to A# minor. */
export const KEY_SIGNATURE_KEYS: readonly string[] = [
  ...[
    "Cb",
    "Gb",
    "Db",
    "Ab",
    "Eb",
    "Bb",
    "F",
    "C",
    "G",
    "D",
    "A",
    "E",
    "B",
    "F#",
    "C#",
  ].map((tonic) => `${tonic} major`),
  ...[
    "Ab",
    "Eb",
    "Bb",
    "F",
    "C",
    "G",
    "D",
    "A",
    "E",
    "B",
    "F#",
    "C#",
    "G#",
    "D#",
    "A#",
  ].map((tonic) => `${tonic} minor`),
];
