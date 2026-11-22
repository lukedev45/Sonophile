import { describe, expect, it } from "vitest";
import { ACCIDENTALS } from "./accidental";
import { ALL_PITCH_CLASSES, unlessUnspellable } from "./arbitraries.testutil";
import { degreeOfPitchClass, pitchClassOfDegree } from "./degree-in-key";
import { parseKey } from "./key";
import { MODE_NAMES } from "./mode";
import { formatPitchClass, parsePitchClass } from "./pitch-class";
import {
  type DegreeNumber,
  formatScaleDegree,
  parseScaleDegree,
} from "./scale-degree";

const NUMBERS: readonly DegreeNumber[] = [1, 2, 3, 4, 5, 6, 7];
const KEY_SIGNATURE_MAJORS = [
  "Cb",
  "Gb",
  "Db",
  "Ab",
  "Eb",
  "Bb",
  "F",
  "C",
  "G",
  "D",
  "A",
  "E",
  "B",
  "F#",
  "C#",
];

describe("pitchClassOfDegree", () => {
  it("ignores the key's mode: degrees are relative to the major scale", () => {
    for (const mode of MODE_NAMES) {
      const key = { tonic: parsePitchClass("A"), mode };
      expect(
        formatPitchClass(pitchClassOfDegree(key, parseScaleDegree("b3"))),
      ).toBe("C");
    }
  });

  it("lowers the tonic for b1", () => {
    const pitchClass = pitchClassOfDegree(
      parseKey("C major"),
      parseScaleDegree("b1"),
    );
    expect(formatPitchClass(pitchClass)).toBe("Cb");
  });

  it("throws when the note would need a triple sharp", () => {
    expect(() =>
      pitchClassOfDegree(parseKey("B# major"), parseScaleDegree("#3")),
    ).toThrow(RangeError);
  });
});

describe("degreeOfPitchClass", () => {
  it("goes by letter even when the tonic is spelled with a double sharp", () => {
    // C is bb2 in B# major: the letter after B is C, and C is two semitones
    // below that key's 2, C##.
    const degree = degreeOfPitchClass(
      parseKey("B# major"),
      parsePitchClass("C"),
    );
    expect(formatScaleDegree(degree)).toBe("bb2");
  });

  it("throws when the alteration would be beyond a double flat", () => {
    expect(() =>
      degreeOfPitchClass(parseKey("C## major"), parsePitchClass("Cbb")),
    ).toThrow(RangeError);
    expect(() =>
      degreeOfPitchClass(parseKey("C## major"), parsePitchClass("Cbb")),
    ).toThrow(
      "Cbb in C## major would be degree 1 altered by -4 semitones; only up to a double sharp or double flat can be named",
    );
  });
});

describe("degree round trip", () => {
  // Brief 1.1: for every tonic, every degree with alteration -1 to +1 maps to
  // a pitch class and back to the same degree. With accidentals limited to ±2,
  // some of those notes cannot be spelled (#3 in B# major would be D###); for
  // those, pitchClassOfDegree must throw a RangeError instead.
  it("maps every spellable degree to a pitch class and back, for all 35 tonics", () => {
    let spellable = 0;
    for (const tonic of ALL_PITCH_CLASSES) {
      const key = { tonic, mode: "major" as const };
      for (const number of NUMBERS) {
        for (const alteration of [-1, 0, 1] as const) {
          const degree = { number, alteration };
          const pitchClass = unlessUnspellable(() =>
            pitchClassOfDegree(key, degree),
          );
          if (pitchClass !== undefined) {
            spellable += 1;
            expect(degreeOfPitchClass(key, pitchClass)).toEqual(degree);
          }
        }
      }
    }
    // 35 tonics x 7 degrees x 3 alterations is 735. Guard against the loop
    // silently skipping most of them.
    expect(spellable).toBeGreaterThan(500);
  });

  it("never needs more than a double sharp or flat for the 15 key-signature majors", () => {
    for (const tonic of KEY_SIGNATURE_MAJORS) {
      const key = parseKey(`${tonic} major`);
      for (const number of NUMBERS) {
        for (const alteration of [-1, 0, 1] as const) {
          expect(() =>
            pitchClassOfDegree(key, { number, alteration }),
          ).not.toThrow();
        }
      }
    }
  });

  it("maps every one of the 35 pitch classes in C major to a degree and back", () => {
    const key = parseKey("C major");
    for (const pitchClass of ALL_PITCH_CLASSES) {
      const degree = degreeOfPitchClass(key, pitchClass);
      expect(pitchClassOfDegree(key, degree)).toEqual(pitchClass);
    }
  });

  it("covers every alteration from -2 to +2", () => {
    const key = parseKey("C major");
    const alterations = ALL_PITCH_CLASSES.map(
      (pitchClass) => degreeOfPitchClass(key, pitchClass).alteration,
    );
    expect(new Set(alterations)).toEqual(new Set(ACCIDENTALS));
  });
});
