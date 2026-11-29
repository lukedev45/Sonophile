import { letterIndex, naturalSemitones } from "./letter";
import { parseError } from "./parse-error";
import { formatPitchClass, type PitchClass, readSpelling } from "./pitch-class";

/**
 * A spelled note in a particular octave, in scientific pitch notation: C4 is
 * middle C. The octave number changes at C and follows the letter, so B#3
 * sounds the same as C4 and Cb4 the same as B3.
 */
export type Pitch = PitchClass &
  Readonly<{
    octave: number;
  }>;

// An octave is 0, or an optional minus sign then digits without a leading
// zero. That gives every octave exactly one spelling, so "C-0" and "C04" are
// rejected rather than quietly read as C0 and C4.
const OCTAVE_PATTERN = /^(0|-?[1-9][0-9]*)$/;

// Keeps midiNumber ((octave + 1) * 12 + 13) and staffPosition (octave * 7 + 6)
// within Number.MAX_SAFE_INTEGER.
const MAX_OCTAVE = Math.floor((Number.MAX_SAFE_INTEGER - 25) / 12);

/** The MIDI note number: C4 (middle C) is 60, A4 is 69. */
export function midiNumber(pitch: Pitch): number {
  return (
    (pitch.octave + 1) * 12 + naturalSemitones(pitch.letter) + pitch.accidental
  );
}

/**
 * How many letter steps the pitch is above C0, ignoring accidentals: the
 * vertical position of its note head on a stave. The size of an interval in
 * letter steps is the difference between two of these.
 */
export function staffPosition(pitch: Pitch): number {
  return pitch.octave * 7 + letterIndex(pitch.letter);
}

/** The pitch class of a pitch, dropping the octave. */
export function pitchClassOf(pitch: Pitch): PitchClass {
  return { letter: pitch.letter, accidental: pitch.accidental };
}

/** Same spelling and octave: B#3 equals B#3, but not C4. */
export function pitchesEqual(a: Pitch, b: Pitch): boolean {
  return (
    a.letter === b.letter &&
    a.accidental === b.accidental &&
    a.octave === b.octave
  );
}

/** Same sound whatever the spelling: B#3 and C4 are enharmonic. */
export function pitchesEnharmonic(a: Pitch, b: Pitch): boolean {
  return midiNumber(a) === midiNumber(b);
}

export function parsePitch(text: string): Pitch {
  const { pitchClass, rest } = readSpelling("pitch", text);
  if (!OCTAVE_PATTERN.test(rest)) {
    throw parseError(
      "pitch",
      text,
      rest === ""
        ? "missing the octave number, as in C4"
        : `${JSON.stringify(rest)} is not an octave number`,
    );
  }
  const octave = Number(rest);
  if (Math.abs(octave) > MAX_OCTAVE) {
    throw parseError("pitch", text, "the octave number is too large");
  }
  return { ...pitchClass, octave };
}

export function formatPitch(pitch: Pitch): string {
  return formatPitchClass(pitch) + String(pitch.octave);
}
