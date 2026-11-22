import { describe, expect, it } from "vitest";
import {
  formatLetter,
  LETTERS,
  letterAt,
  letterIndex,
  naturalSemitones,
  parseLetter,
} from "./letter";

describe("letters", () => {
  it("run C to B, with C at index 0", () => {
    expect(LETTERS.join("")).toBe("CDEFGAB");
    expect(LETTERS.map(letterIndex)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it("have the natural notes' distances above C", () => {
    expect(LETTERS.map(naturalSemitones)).toEqual([0, 2, 4, 5, 7, 9, 11]);
  });
});

describe("letterAt", () => {
  it("wraps upwards and downwards", () => {
    expect(letterAt(0)).toBe("C");
    expect(letterAt(6)).toBe("B");
    expect(letterAt(7)).toBe("C");
    expect(letterAt(-1)).toBe("B");
    expect(letterAt(-8)).toBe("B");
  });

  it("rejects a non-integer index", () => {
    expect(() => letterAt(1.5)).toThrow(RangeError);
    expect(() => letterAt(1.5)).toThrow(
      "A letter index must be an integer, not 1.5",
    );
  });
});

describe("parseLetter and formatLetter", () => {
  it("round-trip every letter", () => {
    for (const letter of LETTERS) {
      expect(parseLetter(formatLetter(letter))).toBe(letter);
    }
  });

  it.each(["", "H", "c", "CD", " C"])("reject %j", (text) => {
    expect(() => parseLetter(text)).toThrow(SyntaxError);
    expect(() => parseLetter(text)).toThrow(
      `Invalid letter ${JSON.stringify(text)}: expected one capital letter, A to G`,
    );
  });
});
