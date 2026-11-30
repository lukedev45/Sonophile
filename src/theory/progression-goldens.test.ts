import { describe, expect, it } from "vitest";
import { parseKey } from "./key";
import {
  generateProgression,
  PROGRESSION_GENERATOR_VERSION,
} from "./progression";
import {
  checkProgressionGoldens,
  describeProgression,
  PROGRESSION_GOLDENS,
} from "./progression-goldens";
import {
  PROGRESSION_PRESETS,
  progressionSettings,
} from "./progression-presets";
import { MAX_SEED } from "./random";

describe("the golden progressions of generator version 1", () => {
  it("are for version 1", () => {
    expect(PROGRESSION_GENERATOR_VERSION).toBe(1);
  });

  for (const result of checkProgressionGoldens()) {
    it(`${result.name} is ${result.expected}`, () => {
      expect(result.actual).toBe(result.expected);
      expect(result.pass).toBe(true);
    });
  }

  it("cover presets A, B and C, seed 0 and the largest seed", () => {
    expect(new Set(PROGRESSION_GOLDENS.map((golden) => golden.preset))).toEqual(
      new Set(["A", "B", "C"]),
    );
    const seeds = PROGRESSION_GOLDENS.map((golden): number => golden.seed);
    expect(seeds).toContain(0);
    expect(seeds).toContain(MAX_SEED);
  });
});

describe("describeProgression", () => {
  it("writes each chord as its canonical roman numeral", () => {
    const progression = generateProgression(
      progressionSettings(parseKey("C major"), PROGRESSION_PRESETS.A),
      1,
    );
    expect(describeProgression(progression)).toBe(
      PROGRESSION_GOLDENS.find(
        (golden) =>
          golden.key === "C major" &&
          golden.preset === "A" &&
          golden.seed === 1,
      )?.expected,
    );
  });
});
