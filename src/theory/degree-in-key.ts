import { isAccidental } from "./accidental";
import { mod } from "./integer";
import { transposePitchClass } from "./interval";
import { type Key, formatKey } from "./key";
import { letterIndex } from "./letter";
import { chroma, formatPitchClass, type PitchClass } from "./pitch-class";
import {
  degreeInterval,
  type ScaleDegree,
  toDegreeNumber,
} from "./scale-degree";

/**
 * The spelled pitch class of a degree in a key: in F# major, 7 is E#; in A
 * major, b3 is C. Degrees are relative to the major scale on the tonic, so the
 * key's mode does not change the answer. Throws a RangeError if the note would
 * need more than a double sharp or flat (#3 in B# major would be D###).
 */
export function pitchClassOfDegree(key: Key, degree: ScaleDegree): PitchClass {
  return transposePitchClass(key.tonic, degreeInterval(degree));
}

/**
 * The degree of a spelled pitch class in a key. It goes by spelling, not
 * sound: in C major, F# is #4 and Gb is b5. The letter gives the number and
 * the sound gives the alteration. Throws a RangeError if the alteration would
 * be beyond a double sharp or flat.
 */
export function degreeOfPitchClass(
  key: Key,
  pitchClass: PitchClass,
): ScaleDegree {
  const steps = mod(
    letterIndex(pitchClass.letter) - letterIndex(key.tonic.letter),
    7,
  );
  const number = toDegreeNumber(steps + 1);
  const major = degreeInterval({ number, alteration: 0 }).semitones;
  // Distance above the major-scale note, brought into -6..5. Both accidentals
  // are within ±2 and the natural letters differ from the major scale by at
  // most a semitone, so the true alteration is within ±5 and this is exact.
  const alteration =
    mod(chroma(pitchClass) - chroma(key.tonic) - major + 6, 12) - 6;
  if (!isAccidental(alteration)) {
    throw new RangeError(
      `${formatPitchClass(pitchClass)} in ${formatKey(key)} would be degree ` +
        `${number} altered by ${alteration} semitones; only up to a double ` +
        `sharp or double flat can be named`,
    );
  }
  return { number, alteration };
}
