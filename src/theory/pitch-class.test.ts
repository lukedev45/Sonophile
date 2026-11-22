import { describe, expect, it } from "vitest";
import { ALL_PITCH_CLASSES } from "./arbitraries.testutil";
import {
  chroma,
  formatPitchClass,
  parsePitchClass,
  pitchClassesEnharmonic,
  pitchClassesEqual,
} from "./pitch-class";

const pc = parsePitchClass;

describe("chroma", () => {
  it.each([
    ["C", 0],
    ["B#", 0],
    ["Dbb", 0],
    ["Cb", 11],
    ["E#", 5],
    ["Bbb", 9],
    ["B##", 1],
  ])("of %s is %i", (text, expected) => {
    expect(chroma(pc(text))).toBe(expected);
  });
});

describe("equality and enharmonic equivalence", () => {
  it("treat E# and F as the same sound but different spellings", () => {
    expect(pitchClassesEqual(pc("E#"), pc("F"))).toBe(false);
    expect(pitchClassesEnharmonic(pc("E#"), pc("F"))).toBe(true);
  });

  it("treat the same spelling as equal", () => {
    expect(pitchClassesEqual(pc("E#"), pc("E#"))).toBe(true);
  });

  it("tell different sounds apart", () => {
    expect(pitchClassesEqual(pc("E"), pc("F"))).toBe(false);
    expect(pitchClassesEnharmonic(pc("E"), pc("F"))).toBe(false);
  });
});

describe("parsePitchClass", () => {
  it("reads x as a double sharp", () => {
    expect(pc("Fx")).toEqual({ letter: "F", accidental: 2 });
    expect(formatPitchClass(pc("Fx"))).toBe("F##");
  });

  it.each([
    ["", "it is empty"],
    ["H", 'expected a capital letter A to G at the start, not "H"'],
    ["c#", 'expected a capital letter A to G at the start, not "c"'],
    [" C", 'expected a capital letter A to G at the start, not " "'],
    ["C###", '"###" is not an accidental; use #, ##, x, b or bb'],
    ["C#b", '"#b" is not an accidental; use #, ##, x, b or bb'],
    ["C4", 'unexpected "4" after the note name (a pitch class has no octave)'],
    [
      "C #",
      'unexpected " #" after the note name (a pitch class has no octave)',
    ],
  ])("rejects %j: %s", (text, reason) => {
    expect(() => pc(text)).toThrow(SyntaxError);
    expect(() => pc(text)).toThrow(
      `Invalid pitch class ${JSON.stringify(text)}: ${reason}`,
    );
  });
});

describe("parsePitchClass and formatPitchClass", () => {
  it("round-trip all 35 pitch classes", () => {
    for (const pitchClass of ALL_PITCH_CLASSES) {
      expect(pc(formatPitchClass(pitchClass))).toEqual(pitchClass);
    }
  });
});
