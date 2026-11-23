import { pitchClassOfDegree } from "./degree-in-key";
import { elementAt } from "./element-at";
import { mod } from "./integer";
import { type Interval, parseInterval, transposePitchClass } from "./interval";
import type { Key } from "./key";
import { modeDegrees, type ModeName } from "./mode";
import type { PitchClass } from "./pitch-class";
import {
  degreeInterval,
  formatScaleDegree,
  type ScaleDegree,
} from "./scale-degree";

export const CHORD_QUALITIES = [
  "major",
  "minor",
  "diminished",
  "augmented",
] as const;

export type ChordQuality = (typeof CHORD_QUALITIES)[number];

/**
 * A root-position triad in a key: the degree it is built on and its quality.
 * Because the root is a degree, not a note name, the same chord works in every
 * key, and borrowed chords need no special case: bVII is root b7, major.
 */
export type Chord = Readonly<{
  root: ScaleDegree;
  quality: ChordQuality;
}>;

/** A triad's tones from the root up: root, third, fifth. */
export type ChordTones = readonly [PitchClass, PitchClass, PitchClass];

// The third and fifth above the root that make each quality.
const QUALITY_INTERVALS: Readonly<
  Record<ChordQuality, readonly [Interval, Interval]>
> = {
  major: [parseInterval("M3"), parseInterval("P5")],
  minor: [parseInterval("m3"), parseInterval("P5")],
  diminished: [parseInterval("m3"), parseInterval("d5")],
  augmented: [parseInterval("M3"), parseInterval("A5")],
};

/**
 * The spelled tones of a chord in a key. Each is the root transposed by the
 * quality's interval, so the third is always two letters above the root and
 * the fifth four: D# minor's V is A# C## E#, not A# D E#. Throws a RangeError
 * if a tone would need more than a double sharp or flat.
 */
export function chordTones(key: Key, chord: Chord): ChordTones {
  const root = pitchClassOfDegree(key, chord.root);
  const [third, fifth] = QUALITY_INTERVALS[chord.quality];
  return [
    root,
    transposePitchClass(root, third),
    transposePitchClass(root, fifth),
  ];
}

/**
 * The quality of a triad whose third and fifth are these many semitones above
 * its root. Throws a RangeError for anything else (a suspended or other
 * non-tertian shape), which no mode in this module produces.
 */
export function triadQuality(
  thirdSemitones: number,
  fifthSemitones: number,
): ChordQuality {
  const quality = CHORD_QUALITIES.find((candidate) => {
    const [third, fifth] = QUALITY_INTERVALS[candidate];
    return (
      third.semitones === thirdSemitones && fifth.semitones === fifthSemitones
    );
  });
  if (quality === undefined) {
    throw new RangeError(
      `No triad quality has a third of ${thirdSemitones} and a fifth of ${fifthSemitones} semitones`,
    );
  }
  return quality;
}

/**
 * The triad a mode builds on one of its own degrees, stacking the mode's next
 * two thirds: in minor, the triad on b3 is b3, 5 and b7, a major chord (bIII).
 * The quality depends only on the mode, so no tonic is needed. Throws a
 * RangeError if the degree is not in the mode (3 in minor, whose third degree
 * is b3).
 */
export function diatonicTriad(mode: ModeName, degree: ScaleDegree): Chord {
  const degrees = modeDegrees(mode);
  const index = degrees.findIndex(
    (candidate) =>
      candidate.number === degree.number &&
      candidate.alteration === degree.alteration,
  );
  if (index === -1) {
    const actual = elementAt(degrees, degree.number - 1);
    throw new RangeError(
      `${formatScaleDegree(degree)} is not a degree of ${mode}; its degree ${degree.number} is ${formatScaleDegree(actual)}`,
    );
  }

  const root = elementAt(degrees, index);
  const above = (offset: number): number =>
    mod(
      degreeInterval(elementAt(degrees, (index + offset) % 7)).semitones -
        degreeInterval(root).semitones,
      12,
    );
  return { root, quality: triadQuality(above(2), above(4)) };
}

/** The mode's seven diatonic triads, on degrees 1 to 7. */
export function diatonicTriads(mode: ModeName): readonly Chord[] {
  return modeDegrees(mode).map((degree) => diatonicTriad(mode, degree));
}
