import { type Chord, chordTones, type ChordTones } from "./chord";
import { elementAt } from "./element-at";
import type { Key } from "./key";
import { midiNumber, type Pitch } from "./pitch";
import type { PitchClass } from "./pitch-class";
import {
  BASS_LOWEST,
  pitchInOctaveFrom,
  TONIC_LOWEST,
  UPPER_HIGHEST,
  UPPER_LOWEST,
} from "./register";

/** Three upper voices, lowest first. */
export type UpperVoices = readonly [Pitch, Pitch, Pitch];

/** How a chord is played: the root in the bass, three voices above it. */
export type Voicing = Readonly<{
  bass: Pitch;
  upper: UpperVoices;
}>;

/**
 * Voices a progression the way a pianist plays a cadence, deterministically:
 *
 * - the bass plays each root between E2 and D#3
 * - the upper voices are the three chord tones in close position (within an
 *   octave) between E3 and G5
 * - the first chord is in root position, its root between G3 and F#4
 * - every later chord takes the close-position arrangement that moves least in
 *   total from the previous chord, matching voices lowest to lowest; on a tie,
 *   the one with the lower top note
 *
 * Throws a RangeError if a chord tone cannot be spelled in this key.
 */
export function voiceChords(
  key: Key,
  chords: readonly Chord[],
): readonly Voicing[] {
  const voicings: Voicing[] = [];
  let previous: UpperVoices | undefined;
  for (const chord of chords) {
    const tones = chordTones(key, chord);
    const upper =
      previous === undefined
        ? stack(tones, TONIC_LOWEST)
        : closest(closePositions(tones), previous);
    voicings.push({ bass: pitchInOctaveFrom(tones[0], BASS_LOWEST), upper });
    previous = upper;
  }
  return voicings;
}

// Places three tones upwards: the first in the octave starting at `lowest`,
// each of the others at the nearest pitch above the one before. Each step up
// is under an octave and a triad's three steps add up to one, so the result
// always spans less than an octave: close position.
function stack(
  [bottom, middle, top]: readonly [PitchClass, PitchClass, PitchClass],
  lowest: number,
): UpperVoices {
  const first = pitchInOctaveFrom(bottom, lowest);
  const second = pitchInOctaveFrom(middle, midiNumber(first) + 1);
  return [first, second, pitchInOctaveFrom(top, midiNumber(second) + 1)];
}

// Every close-position arrangement of the chord within the upper range: each
// of the three tones at the bottom (root position and both inversions), at
// every octave that fits.
function closePositions([root, third, fifth]: ChordTones): UpperVoices[] {
  const rotations = [
    [root, third, fifth],
    [third, fifth, root],
    [fifth, root, third],
  ] as const;
  const arrangements: UpperVoices[] = [];
  for (const rotation of rotations) {
    for (let lowest = UPPER_LOWEST; lowest <= UPPER_HIGHEST; lowest += 12) {
      const voices = stack(rotation, lowest);
      if (midiNumber(voices[2]) <= UPPER_HIGHEST) {
        arrangements.push(voices);
      }
    }
  }
  return arrangements;
}

function closest(
  candidates: readonly UpperVoices[],
  previous: UpperVoices,
): UpperVoices {
  const movement = (voices: UpperVoices): number =>
    voices.reduce(
      (total, voice, index) =>
        total +
        Math.abs(midiNumber(voice) - midiNumber(elementAt(previous, index))),
      0,
    );
  const top = (voices: UpperVoices): number => midiNumber(voices[2]);

  let best = elementAt(candidates, 0);
  for (const candidate of candidates) {
    const difference = movement(candidate) - movement(best);
    if (difference < 0 || (difference === 0 && top(candidate) < top(best))) {
      best = candidate;
    }
  }
  return best;
}
