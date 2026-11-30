import { defaultCadence } from "./cadence";
import type { Chord } from "./chord";
import { parseInterval, transposePitch } from "./interval";
import type { Key } from "./key";
import type { Melody } from "./melody";
import { modeDegrees } from "./mode";
import type { Pitch } from "./pitch";
import { pitchInOctaveFrom, TONIC_LOWEST } from "./register";
import { degreeInterval } from "./scale-degree";
import type { Timeline } from "./timeline";
import { type Voicing, voiceChords } from "./voicing";

const OCTAVE = parseInterval("P8");

function chordPitches(voicing: Voicing) {
  return [voicing.bass, ...voicing.upper];
}

/**
 * The key's default cadence, voiced: one beat per chord and two for the last,
 * which is the tonic arriving home. Throws for modes without a default
 * cadence.
 */
export function cadenceTimeline(key: Key): Timeline {
  const voicings = voiceChords(key, defaultCadence(key.mode));
  return voicings.map((voicing, index) => ({
    start: index,
    length: index === voicings.length - 1 ? 2 : 1,
    pitches: chordPitches(voicing),
  }));
}

/**
 * A progression, voiced with voiceChords (root in the bass, close position
 * above, first chord in root position, then least movement), two beats per
 * chord. One chord gives the same events as chordTimeline.
 */
export function progressionTimeline(
  key: Key,
  chords: readonly Chord[],
): Timeline {
  return voiceChords(key, chords).map((voicing, index) => ({
    start: index * 2,
    length: 2,
    pitches: chordPitches(voicing),
  }));
}

/** One chord, voiced as the first chord of a progression, held for two beats. */
export function chordTimeline(key: Key, chord: Chord): Timeline {
  return progressionTimeline(key, [chord]);
}

/**
 * The key's scale from the tonic up to the tonic an octave above, one beat per
 * note. The tonic sits between G3 and F#4, and every note is the tonic
 * transposed by its degree's interval, so spelling and octave numbers are
 * right: in B major the second note is C#4, not C#3.
 */
export function scaleTimeline(key: Key): Timeline {
  const tonic = pitchInOctaveFrom(key.tonic, TONIC_LOWEST);
  const pitches = [
    ...modeDegrees(key.mode).map((degree) =>
      transposePitch(tonic, degreeInterval(degree)),
    ),
    transposePitch(tonic, OCTAVE),
  ];
  return pitches.map((pitch, index) => ({
    start: index,
    length: 1,
    pitches: [pitch],
  }));
}

/** Single notes, one beat each, in order: a phrase without rhythm. */
export function notesTimeline(pitches: readonly Pitch[]): Timeline {
  return pitches.map((pitch, index) => ({
    start: index,
    length: 1,
    pitches: [pitch],
  }));
}

/** A generated phrase, one beat per note. */
export function melodyTimeline(melody: Melody): Timeline {
  return notesTimeline(melody.notes.map((note) => note.pitch));
}
