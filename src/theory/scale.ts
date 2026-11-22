import { pitchClassOfDegree } from "./degree-in-key";
import type { Key } from "./key";
import { modeDegrees } from "./mode";
import type { PitchClass } from "./pitch-class";

/**
 * The key's seven spelled pitch classes from the tonic up: F# major is
 * F# G# A# B C# D# E#. Each note is the tonic transposed by its degree's
 * interval, so every note takes the next letter and keys that need double
 * sharps or flats (G# harmonic minor's F##) come out right. Throws a
 * RangeError if a note would need more than a double sharp or flat.
 */
export function scaleOfKey(key: Key): readonly PitchClass[] {
  return modeDegrees(key.mode).map((degree) => pitchClassOfDegree(key, degree));
}
