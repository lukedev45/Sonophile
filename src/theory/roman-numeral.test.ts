import { describe, expect, it } from "vitest";
import { ACCIDENTALS } from "./accidental";
import { CHORD_QUALITIES, type Chord } from "./chord";
import { formatRomanNumeral, parseRomanNumeral } from "./roman-numeral";
import { parseScaleDegree, type DegreeNumber } from "./scale-degree";

const NUMBERS: readonly DegreeNumber[] = [1, 2, 3, 4, 5, 6, 7];

function chord(degree: string, quality: Chord["quality"]): Chord {
  return { root: parseScaleDegree(degree), quality };
}

describe("formatRomanNumeral", () => {
  it.each([
    [chord("1", "major"), "I"],
    [chord("2", "minor"), "ii"],
    [chord("7", "diminished"), "vii°"],
    [chord("b3", "augmented"), "bIII+"],
    [chord("#4", "diminished"), "#iv°"],
    [chord("bb2", "minor"), "bbii"],
    [chord("##6", "major"), "##VI"],
  ])("writes %o as %s", (value, expected) => {
    expect(formatRomanNumeral(value)).toBe(expected);
  });
});

describe("parseRomanNumeral", () => {
  it("accepts o for °, and x for a double sharp", () => {
    expect(parseRomanNumeral("viio")).toEqual(chord("7", "diminished"));
    expect(parseRomanNumeral("xIV")).toEqual(chord("##4", "major"));
  });

  const numeral =
    "expected an optional accidental, then a numeral from I to VII, as in bVII or ii";

  it.each([
    ["", numeral],
    ["b", numeral],
    [" V", numeral],
    ["VIII", numeral],
    ["IIII", numeral],
    ["X", numeral],
    ["iI", "a numeral is all upper case (major) or all lower case (minor)"],
    [
      "I°",
      "upper case means major or augmented; a diminished chord is lower case, as in vii°",
    ],
    [
      "Io",
      "upper case means major or augmented; a diminished chord is lower case, as in vii°",
    ],
    [
      "ii+",
      "lower case means minor or diminished; an augmented chord is upper case, as in III+",
    ],
    [
      "V7",
      'unexpected "7" after the numeral; only ° (or o) for diminished and + for augmented may follow it',
    ],
    [
      "V ",
      'unexpected " " after the numeral; only ° (or o) for diminished and + for augmented may follow it',
    ],
    ["###V", '"###" is not an accidental; use #, ##, x, b or bb'],
    ["#bV", '"#b" is not an accidental; use #, ##, x, b or bb'],
  ])("rejects %j: %s", (text, reason) => {
    expect(() => parseRomanNumeral(text)).toThrow(SyntaxError);
    expect(() => parseRomanNumeral(text)).toThrow(
      `Invalid roman numeral ${JSON.stringify(text)}: ${reason}`,
    );
  });
});

describe("parseRomanNumeral and formatRomanNumeral", () => {
  it("round-trip every root (35) with every quality (4)", () => {
    let count = 0;
    for (const number of NUMBERS) {
      for (const alteration of ACCIDENTALS) {
        for (const quality of CHORD_QUALITIES) {
          const value: Chord = { root: { number, alteration }, quality };
          expect(parseRomanNumeral(formatRomanNumeral(value))).toEqual(value);
          count += 1;
        }
      }
    }
    expect(count).toBe(140);
  });
});
