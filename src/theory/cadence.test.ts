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

  const others = MODE_NAMES.filter(
    (mode) => mode !== "major" && mode !== "minor",
  );

  it.each(others)("throws for %s", (mode) => {
    expect(() => defaultCadence(mode)).toThrow(
      `No default cadence for ${mode}: only major and minor have one so far (modal cadences are a Phase 3 decision)`,
    );
  });

  it("is reported by hasDefaultCadence for major and minor only", () => {
    expect(MODE_NAMES.filter(hasDefaultCadence)).toEqual(["major", "minor"]);
  });
});
