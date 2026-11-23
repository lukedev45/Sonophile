const NOTE_NAMES = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
] as const;

/**
 * The note name Tone.js should be given for a MIDI note number: 69 is "A4".
 *
 * This conversion must always be explicit. Tone.js reads a bare number as a
 * frequency in hertz, so passing 69 would play 69 Hz, not A4. Sharps only:
 * Tone.js needs the sound, and spelling (B#3 or C4) is the theory module's
 * business, settled before a pitch becomes a MIDI number.
 */
export function midiToToneNote(midi: number): string {
  if (!Number.isInteger(midi) || midi < 0 || midi > 127) {
    throw new RangeError(
      `A MIDI note number must be an integer from 0 to 127, not ${midi}`,
    );
  }
  const name = NOTE_NAMES[midi % 12];
  // MIDI 0 is C-1, so the octave is one less than the number of whole octaves.
  return `${name ?? ""}${Math.floor(midi / 12) - 1}`;
}
