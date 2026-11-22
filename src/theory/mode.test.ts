import { describe, expect, it } from "vitest";
import { formatMode, MODE_NAMES, modeDegrees, parseMode } from "./mode";
import { formatScaleDegree } from "./scale-degree";

describe("modeDegrees", () => {
  // The table from Brief 1.1, written out again so a typo in mode.ts fails.
  it.each([
    ["major", "1 2 3 4 5 6 7"],
    ["dorian", "1 2 b3 4 5 6 b7"],
    ["phrygian", "1 b2 b3 4 5 b6 b7"],
    ["lydian", "1 2 3 #4 5 6 7"],
    ["mixolydian", "1 2 3 4 5 6 b7"],
    ["minor", "1 2 b3 4 5 b6 b7"],
    ["locrian", "1 b2 b3 4 b5 b6 b7"],
    ["harmonic minor", "1 2 b3 4 5 b6 7"],
    ["melodic minor", "1 2 b3 4 5 6 7"],
  ] as const)("%s is %s", (mode, expected) => {
    expect(modeDegrees(mode).map(formatScaleDegree).join(" ")).toBe(expected);
  });

  it("gives every mode the numbers 1 to 7 in order", () => {
    for (const mode of MODE_NAMES) {
      expect(modeDegrees(mode).map((degree) => degree.number)).toEqual([
        1, 2, 3, 4, 5, 6, 7,
      ]);
    }
  });
});

describe("parseMode and formatMode", () => {
  it("round-trip all nine modes", () => {
    expect(MODE_NAMES).toHaveLength(9);
    for (const mode of MODE_NAMES) {
      expect(parseMode(formatMode(mode))).toBe(mode);
    }
  });

  it.each(["", "Major", "aeolian", "ionian", "harmonic  minor", "minor "])(
    "rejects %j",
    (text) => {
      expect(() => parseMode(text)).toThrow(SyntaxError);
      expect(() => parseMode(text)).toThrow(
        `Invalid mode ${JSON.stringify(text)}: expected one of major, dorian, phrygian, lydian, mixolydian, minor, locrian, harmonic minor, melodic minor (in lower case)`,
      );
    },
  );
});
