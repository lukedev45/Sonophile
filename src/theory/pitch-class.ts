import {
  ACCIDENTAL_CHARACTERS,
  type Accidental,
  accidentalFromSymbols,
  formatAccidental,
} from "./accidental";
import { mod } from "./integer";
import { LETTERS, type Letter, naturalSemitones } from "./letter";
import { parseError } from "./parse-error";

/**
 * A spelled note without an octave, such as E# or Bbb. The spelling is kept:
 * E# and F sound the same but are different pitch classes.
 */
export type PitchClass = Readonly<{
  letter: Letter;
  accidental: Accidental;
}>;

/**
 * Semitones above C, from 0 to 11. This is the sound without the spelling, so
 * E# and F share a chroma (5), as do B# and C (0).
 */
export function chroma(pitchClass: PitchClass): number {
  return mod(naturalSemitones(pitchClass.letter) + pitchClass.accidental, 12);
}

/** Same spelling: E# equals E#, but not F. */
export function pitchClassesEqual(a: PitchClass, b: PitchClass): boolean {
  return a.letter === b.letter && a.accidental === b.accidental;
}

/** Same sound whatever the spelling: E# and F are enharmonic. */
export function pitchClassesEnharmonic(a: PitchClass, b: PitchClass): boolean {
  return chroma(a) === chroma(b);
}

/**
 * Reads the letter and accidental at the start of `text` and returns what
 * follows them, for the pitch class and pitch parsers to check in their own
 * way. Errors name `kind` so they describe what the caller was parsing.
 */
export function readSpelling(
  kind: string,
  text: string,
): { pitchClass: PitchClass; rest: string } {
  const first = text.charAt(0);
  const letter = LETTERS.find((candidate) => candidate === first);
  if (letter === undefined) {
    throw parseError(
      kind,
      text,
      text === ""
        ? "it is empty"
        : `expected a capital letter A to G at the start, not ${JSON.stringify(first)}`,
    );
  }

  let end = 1;
  while (
    end < text.length &&
    ACCIDENTAL_CHARACTERS.includes(text.charAt(end))
  ) {
    end += 1;
  }
  const symbols = text.slice(1, end);
  const accidental = accidentalFromSymbols(symbols);
  if (accidental === undefined) {
    throw parseError(
      kind,
      text,
      `${JSON.stringify(symbols)} is not an accidental; use #, ##, x, b or bb`,
    );
  }

  return { pitchClass: { letter, accidental }, rest: text.slice(end) };
}

export function parsePitchClass(text: string): PitchClass {
  const { pitchClass, rest } = readSpelling("pitch class", text);
  if (rest !== "") {
    throw parseError(
      "pitch class",
      text,
      `unexpected ${JSON.stringify(rest)} after the note name (a pitch class has no octave)`,
    );
  }
  return pitchClass;
}

export function formatPitchClass(pitchClass: PitchClass): string {
  return pitchClass.letter + formatAccidental(pitchClass.accidental);
}
