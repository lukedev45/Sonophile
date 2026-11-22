import { describe, expect, it } from "vitest";
import {
  ACCIDENTALS,
  accidentalFromSymbols,
  formatAccidental,
  isAccidental,
  parseAccidental,
} from "./accidental";

describe("isAccidental", () => {
  it("accepts double flat to double sharp", () => {
    for (const accidental of ACCIDENTALS) {
      expect(isAccidental(accidental)).toBe(true);
    }
  });

  it("rejects anything further, and fractions", () => {
    expect(isAccidental(3)).toBe(false);
    expect(isAccidental(-3)).toBe(false);
    expect(isAccidental(0.5)).toBe(false);
  });
});

describe("parseAccidental", () => {
  it.each([
    ["bb", -2],
    ["b", -1],
    ["", 0],
    ["#", 1],
    ["##", 2],
    ["x", 2],
  ])("reads %j as %i", (text, expected) => {
    expect(parseAccidental(text)).toBe(expected);
  });

  it.each(["###", "bbb", "#b", "xx", "#x", "s", " "])("rejects %j", (text) => {
    expect(() => parseAccidental(text)).toThrow(SyntaxError);
    expect(() => parseAccidental(text)).toThrow(
      `Invalid accidental ${JSON.stringify(text)}: expected #, ##, x, b, bb, or nothing for a natural`,
    );
  });

  it("returns undefined from the shared reader instead of throwing", () => {
    expect(accidentalFromSymbols("###")).toBeUndefined();
  });
});

describe("formatAccidental", () => {
  it("writes double sharps as ##, never x", () => {
    expect(ACCIDENTALS.map(formatAccidental)).toEqual([
      "bb",
      "b",
      "",
      "#",
      "##",
    ]);
  });

  it("round-trips through parseAccidental", () => {
    for (const accidental of ACCIDENTALS) {
      expect(parseAccidental(formatAccidental(accidental))).toBe(accidental);
    }
  });
});
