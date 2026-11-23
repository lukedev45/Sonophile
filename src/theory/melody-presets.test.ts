import { describe, expect, it } from "vitest";
import { parseKey } from "./key";
import { checkMelodySettings } from "./melody";
import { MELODY_PRESETS, melodySettings } from "./melody-presets";
import { formatScaleDegree } from "./scale-degree";

describe("MELODY_PRESETS", () => {
  it("are the brief's settings A, B and C", () => {
    expect(MELODY_PRESETS).toEqual({
      A: {
        length: 5,
        degrees: [1, 2, 3, 4, 5],
        range: { low: 0, high: 7 },
        maxMove: 2,
        endDegrees: [1],
      },
      B: {
        length: 5,
        degrees: [1, 2, 3, 4, 5, 6, 7],
        range: { low: 0, high: 7 },
        maxMove: 2,
        endDegrees: [1],
      },
      C: {
        length: 6,
        degrees: [1, 2, 3, 4, 5, 6, 7],
        range: { low: -3, high: 7 },
        maxMove: 4,
        startDegrees: [1, 3, 5],
        endDegrees: [1],
      },
    });
  });

  it("can all be satisfied in every major and minor key on the everyday tonics", () => {
    for (const tonic of [
      "C",
      "G",
      "D",
      "A",
      "E",
      "B",
      "F#",
      "C#",
      "F",
      "Bb",
      "Eb",
      "Ab",
      "Db",
      "Gb",
      "Cb",
      "G#",
      "D#",
      "A#",
    ]) {
      for (const mode of ["major", "minor"]) {
        for (const recipe of Object.values(MELODY_PRESETS)) {
          expect(() =>
            checkMelodySettings(
              melodySettings(parseKey(`${tonic} ${mode}`), recipe),
            ),
          ).not.toThrow();
        }
      }
    }
  });
});

describe("melodySettings", () => {
  it("takes each degree number from the key's mode: 3 is b3 in minor", () => {
    const value = melodySettings(parseKey("A minor"), MELODY_PRESETS.C);
    expect(value.degrees.map(formatScaleDegree)).toEqual([
      "1",
      "2",
      "b3",
      "4",
      "5",
      "b6",
      "b7",
    ]);
    expect(value.startDegrees?.map(formatScaleDegree)).toEqual([
      "1",
      "b3",
      "5",
    ]);
    expect(value.endDegrees?.map(formatScaleDegree)).toEqual(["1"]);
  });

  it("leaves start degrees out when the recipe does", () => {
    const value = melodySettings(parseKey("C major"), MELODY_PRESETS.A);
    expect(value.startDegrees).toBeUndefined();
    expect(value.allowRepeats).toBeUndefined();
  });
});
