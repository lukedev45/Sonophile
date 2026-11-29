import { elementAt } from "./element-at";
import { mod } from "./integer";
import { transposePitch } from "./interval";
import type { Key } from "./key";
import { modeDegrees } from "./mode";
import type { Pitch } from "./pitch";
import { pitchInOctaveFrom, TONIC_LOWEST } from "./register";
import {
  type DegreeNumber,
  degreeInterval,
  isDegreeNumber,
  type ScaleDegree,
} from "./scale-degree";

// Scale positions count scale notes from the tonic: 0 is the tonic, 1 the
// next note up, 7 the tonic an octave up, -1 the note below the tonic. The
// melody generator places notes by position, and answers are played back by
// position.

function checkPosition(position: number): void {
  if (!Number.isInteger(position)) {
    throw new RangeError(
      `A scale position must be a whole number, not ${position}`,
    );
  }
}

/** The key's degree at a scale position: in A minor, position 2 is b3. */
export function degreeAtPosition(key: Key, position: number): ScaleDegree {
  checkPosition(position);
  return elementAt(modeDegrees(key.mode), mod(position, 7));
}

function transposeDegreeAtOctave(
  key: Key,
  degree: ScaleDegree,
  octaves: number,
): Pitch {
  const interval = degreeInterval(degree);
  return transposePitch(pitchInOctaveFrom(key.tonic, TONIC_LOWEST), {
    steps: interval.steps + octaves * 7,
    semitones: interval.semitones + octaves * 12,
  });
}

/**
 * The spelled pitch at a scale position, with the tonic (position 0) between
 * G3 and F#4 as everywhere else: in B major, position 1 is C#4. The same
 * pitches the melody generator gives its notes.
 */
export function pitchAtPosition(key: Key, position: number): Pitch {
  const degree = degreeAtPosition(key, position);
  const octaves = (position - mod(position, 7)) / 7;
  return transposeDegreeAtOctave(key, degree, octaves);
}

/**
 * The spelled pitch of `degree` (including any alteration, such as `b3` or
 * `#4`) in `key`, placed in the octave whose scale position is nearest to
 * `referencePosition`.
 */
export function pitchOfDegreeNear(
  key: Key,
  degree: ScaleDegree,
  referencePosition: number,
): Pitch {
  const position = nearestPosition(referencePosition, degree.number);
  const octaves = (position - mod(position, 7)) / 7;
  return transposeDegreeAtOctave(key, degree, octaves);
}

/**
 * The position with this degree number nearest to `position`: from the
 * tonic (0), 4 is up at 3 but 5 is down at -3. Measured in scale steps, where
 * the nearest is always within three steps and never tied, because an octave
 * is seven steps. (In semitones a tritone above and below would tie.)
 */
export function nearestPosition(
  position: number,
  degree: DegreeNumber,
): number {
  checkPosition(position);
  if (!isDegreeNumber(degree)) {
    throw new RangeError(`A degree number must be 1 to 7, not ${degree}`);
  }
  // Steps up to the next note with this number, 0 to 6.
  const up = mod(degree - 1 - position, 7);
  return up <= 3 ? position + up : position + up - 7;
}
