import {
  ACCIDENTAL_CHARACTERS,
  accidentalFromSymbols,
  formatAccidental,
} from "./accidental";
import type { Chord, ChordQuality } from "./chord";
import { elementAt } from "./element-at";
import { parseError } from "./parse-error";
import { toDegreeNumber } from "./scale-degree";

const NUMERALS = ["I", "II", "III", "IV", "V", "VI", "VII"] as const;

// Case shows the quality: upper case is major (or augmented, with "+"), lower
// case is minor (or diminished, with "°"). "o" is accepted for "°" because it
// is easier to type; output always uses "°".
const DIMINISHED_SIGNS = ["°", "o"];
const AUGMENTED_SIGN = "+";

/**
 * Writes a chord as a roman numeral, relative to the major scale on the tonic:
 * bIII is a major chord on b3, vii° a diminished chord on 7.
 */
export function formatRomanNumeral(chord: Chord): string {
  const numeral = elementAt(NUMERALS, chord.root.number - 1);
  const upper = chord.quality === "major" || chord.quality === "augmented";
  const sign =
    chord.quality === "augmented"
      ? AUGMENTED_SIGN
      : chord.quality === "diminished"
        ? "°"
        : "";
  return (
    formatAccidental(chord.root.alteration) +
    (upper ? numeral : numeral.toLowerCase()) +
    sign
  );
}

export function parseRomanNumeral(text: string): Chord {
  let end = 0;
  while (
    end < text.length &&
    ACCIDENTAL_CHARACTERS.includes(text.charAt(end))
  ) {
    end += 1;
  }
  const symbols = text.slice(0, end);
  const alteration = accidentalFromSymbols(symbols);
  if (alteration === undefined) {
    throw parseError(
      "roman numeral",
      text,
      `${JSON.stringify(symbols)} is not an accidental; use #, ##, x, b or bb`,
    );
  }

  const start = end;
  while (end < text.length && "IViv".includes(text.charAt(end))) {
    end += 1;
  }
  const letters = text.slice(start, end);
  const index = NUMERALS.findIndex(
    (numeral) => numeral === letters.toUpperCase(),
  );
  if (index === -1) {
    throw parseError(
      "roman numeral",
      text,
      "expected an optional accidental, then a numeral from I to VII, as in bVII or ii",
    );
  }
  const upper = letters === letters.toUpperCase();
  if (!upper && letters !== letters.toLowerCase()) {
    throw parseError(
      "roman numeral",
      text,
      "a numeral is all upper case (major) or all lower case (minor)",
    );
  }

  const sign = text.slice(end);
  const quality = qualityOf(text, upper, sign);
  return { root: { number: toDegreeNumber(index + 1), alteration }, quality };
}

function qualityOf(text: string, upper: boolean, sign: string): ChordQuality {
  if (sign === "") {
    return upper ? "major" : "minor";
  }
  if (sign === AUGMENTED_SIGN) {
    if (!upper) {
      throw parseError(
        "roman numeral",
        text,
        "lower case means minor or diminished; an augmented chord is upper case, as in III+",
      );
    }
    return "augmented";
  }
  if (DIMINISHED_SIGNS.includes(sign)) {
    if (upper) {
      throw parseError(
        "roman numeral",
        text,
        "upper case means major or augmented; a diminished chord is lower case, as in vii°",
      );
    }
    return "diminished";
  }
  throw parseError(
    "roman numeral",
    text,
    `unexpected ${JSON.stringify(sign)} after the numeral; only ° (or o) for diminished and + for augmented may follow it`,
  );
}
