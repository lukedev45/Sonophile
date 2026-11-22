import { mod } from "./integer";
import { parseError } from "./parse-error";

/** The seven note letters in scale order from C, the octave's starting point. */
export const LETTERS = ["C", "D", "E", "F", "G", "A", "B"] as const;

export type Letter = (typeof LETTERS)[number];

const LETTER_INDEX: Readonly<Record<Letter, number>> = {
  C: 0,
  D: 1,
  E: 2,
  F: 3,
  G: 4,
  A: 5,
  B: 6,
};

// Semitones above C of each letter without an accidental. These are also the
// major scale's steps from its tonic, since C major uses only natural notes.
const NATURAL_SEMITONES: Readonly<Record<Letter, number>> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

/** Position of a letter counting up from C: C is 0, B is 6. */
export function letterIndex(letter: Letter): number {
  return LETTER_INDEX[letter];
}

/**
 * The letter at a position counting up from C, wrapping in both directions,
 * so 7 is C again and -1 is B.
 */
export function letterAt(index: number): Letter {
  const letter = LETTERS[mod(index, 7)];
  // mod() maps every integer into 0..6, so only a non-integer index misses.
  if (letter === undefined) {
    throw new RangeError(`A letter index must be an integer, not ${index}`);
  }
  return letter;
}

/** Semitones above C of the letter's natural note: C is 0, B is 11. */
export function naturalSemitones(letter: Letter): number {
  return NATURAL_SEMITONES[letter];
}

export function parseLetter(text: string): Letter {
  const letter = LETTERS.find((candidate) => candidate === text);
  if (letter === undefined) {
    throw parseError("letter", text, "expected one capital letter, A to G");
  }
  return letter;
}

export function formatLetter(letter: Letter): string {
  return letter;
}
