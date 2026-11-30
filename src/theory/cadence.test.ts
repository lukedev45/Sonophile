import { describe, expect, it } from "vitest";
import { defaultCadence, hasDefaultCadence } from "./cadence";
import { MODE_NAMES } from "./mode";
import { formatRomanNumeral } from "./roman-numeral";

describe("defaultCadence", () => {
  it("is I IV V I in major", () => {
    expect(defaultCadence("major").map(formatRomanNumeral)).toEqual([
      "I",
      "IV",
      "V",
      "I",
    ]);
  });

  it("is i iv V i in minor, with a major V", () => {
    expect(defaultCadence("minor").map(formatRomanNumeral)).toEqual([
      "i",
      "iv",
      "V",
      "i",
    ]);
  });

  it.each([
    ["dorian", ["i", "IV", "i"]],
    ["mixolydian", ["I", "bVII", "I"]],
    ["lydian", ["I", "II", "I"]],
    ["phrygian", ["i", "bII", "i"]],
  ] as const)("gives the %s vamp (%s)", (mode, expected) => {
    expect(defaultCadence(mode).map(formatRomanNumeral)).toEqual(expected);
  });

  const unsupported = ["locrian", "harmonic minor", "melodic minor"] as const;

  it.each(unsupported)("throws for %s", (mode) => {
    expect(() => defaultCadence(mode)).toThrow(
      `No default cadence for ${mode}: only major, minor, dorian, mixolydian, lydian and phrygian have one`,
    );
  });

  it("is reported by hasDefaultCadence for major, minor and the four modal modes", () => {
    expect(MODE_NAMES.filter(hasDefaultCadence)).toEqual([
      "major",
      "dorian",
      "phrygian",
      "lydian",
      "mixolydian",
      "minor",
    ]);
  });
});
