import { describe, expect, it } from "vitest";
import { parseKey } from "./key";
import { generateMelody, MELODY_GENERATOR_VERSION } from "./melody";
import {
  checkMelodyGoldens,
  describeMelody,
  MELODY_GOLDENS,
} from "./melody-goldens";
import { MELODY_PRESETS, melodySettings } from "./melody-presets";

describe("the golden phrases of generator version 1", () => {
  it("are for version 1", () => {
    expect(MELODY_GENERATOR_VERSION).toBe(1);
  });

  // Each golden locks the exact output, the order of random draws included.
  // If one fails, the generator's output has changed: either a bug, or an
  // intended change that needs a version bump and new goldens in the same PR.
  for (const result of checkMelodyGoldens()) {
    it(`${result.name} is ${result.expected}`, () => {
      expect(result.actual).toBe(result.expected);
      expect(result.pass).toBe(true);
    });
  }

  it("cover settings A, B and C, major and minor keys, and the largest seed", () => {
    expect(new Set(MELODY_GOLDENS.map((golden) => golden.preset))).toEqual(
      new Set(["A", "B", "C"]),
    );
    expect(MELODY_GOLDENS.some((golden) => golden.key.endsWith("minor"))).toBe(
      true,
    );
    expect(MELODY_GOLDENS.some((golden) => golden.seed === 2147483647)).toBe(
      true,
    );
  });
});

describe("describeMelody", () => {
  it("writes each note's degree and spelled pitch", () => {
    const melody = generateMelody(
      melodySettings(parseKey("A minor"), MELODY_PRESETS.C),
      4,
    );
    expect(describeMelody(melody)).toBe("b3:C4 2:B3 4:D4 5:E4 b6:F4 1:A4");
  });
});
