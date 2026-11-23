import { mod } from "./integer";
import { midiNumber, parsePitch, type Pitch } from "./pitch";
import type { PitchClass } from "./pitch-class";

// Where notes sit, from Briefs 1.2 and 1.4. Each "lowest" starts a window of
// one octave (12 semitones), so a pitch class has exactly one pitch in it.

/** The bass plays the chord root between E2 and D#3 (MIDI 40-51). */
export const BASS_LOWEST = midiNumber(parsePitch("E2"));

/** Upper voices stay between E3 and G5 (MIDI 52-79). */
export const UPPER_LOWEST = midiNumber(parsePitch("E3"));
export const UPPER_HIGHEST = midiNumber(parsePitch("G5"));

/**
 * The tonic sits between G3 and F#4 (MIDI 55-66), and so does the root of the
 * first chord of a progression. Mid-range for most voices and comfortable to
 * sing back.
 */
export const TONIC_LOWEST = midiNumber(parsePitch("G3"));

/**
 * The pitch of `pitchClass` in the octave of MIDI numbers starting at
 * `lowest`: from E2 (40), Cb is Cb3 (47) and B# is B#2 (48). The octave
 * number follows the letter, so it is worked out from the spelled note rather
 * than from the MIDI number alone.
 */
export function pitchInOctaveFrom(
  pitchClass: PitchClass,
  lowest: number,
): Pitch {
  const atOctaveZero = midiNumber({ ...pitchClass, octave: 0 });
  // The smallest octave whose pitch is at or above `lowest`: the distance
  // rounded up to a whole number of octaves, in integers.
  const distance = lowest - atOctaveZero;
  const octave = (distance + mod(0 - distance, 12)) / 12;
  return { ...pitchClass, octave };
}
