import { describe, expect, it } from "vitest";
import {
  CHORD_QUALITIES,
  type Chord,
  chordTones,
  diatonicTriad,
  diatonicTriads,
  triadQuality,
} from "./chord";
import { parseKey } from "./key";
import { MODE_NAMES } from "./mode";
import { formatPitchClass } from "./pitch-class";
import { formatRomanNumeral } from "./roman-numeral";
import { parseScaleDegree } from "./scale-degree";

function chord(degree: string, quality: Chord["quality"]): Chord {
  return { root: parseScaleDegree(degree), quality };
}

function tones(key: string, value: Chord): string {
  return chordTones(parseKey(key), value).map(formatPitchClass).join(" ");
}

describe("chordTones", () => {
  it.each([
    ["C major", chord("1", "major"), "C E G"],
    ["C major", chord("7", "diminished"), "B D F"],
    // The brief's example: the third is C##, two letters above A#, not D.
    ["D# minor", chord("5", "major"), "A# C## E#"],
    // Borrowed chords need no special case: the root is just an altered degree.
    ["C major", chord("b7", "major"), "Bb D F"],
    ["C major", chord("b6", "major"), "Ab C Eb"],
    ["A minor", chord("b3", "augmented"), "C E G#"],
    ["Bb major", chord("7", "diminished"), "A C Eb"],
    ["Cb major", chord("4", "minor"), "Fb Abb Cb"],
  ])("in %s, %o is %s", (key, value, expected) => {
    expect(tones(key, value)).toBe(expected);
  });

  it("throws when a tone would need a triple sharp", () => {
    // B# major's 3 is D##; its augmented fifth would be A###.
    expect(() => tones("B# major", chord("3", "augmented"))).toThrow(
      RangeError,
    );
  });
});

describe("triadQuality", () => {
  it.each([
    [4, 7, "major"],
    [3, 7, "minor"],
    [3, 6, "diminished"],
    [4, 8, "augmented"],
  ])("a third of %i and a fifth of %i is %s", (third, fifth, expected) => {
    expect(triadQuality(third, fifth)).toBe(expected);
  });

  it("rejects shapes that are not one of the four triads", () => {
    expect(() => triadQuality(2, 7)).toThrow(RangeError);
    expect(() => triadQuality(2, 7)).toThrow(
      "No triad quality has a third of 2 and a fifth of 7 semitones",
    );
  });

  it("knows four qualities", () => {
    expect(CHORD_QUALITIES).toEqual([
      "major",
      "minor",
      "diminished",
      "augmented",
    ]);
  });
});

describe("diatonicTriad", () => {
  it("builds on the mode's own degree", () => {
    expect(diatonicTriad("minor", parseScaleDegree("b3"))).toEqual(
      chord("b3", "major"),
    );
  });

  it("rejects a degree the mode does not have, saying what it has instead", () => {
    expect(() => diatonicTriad("minor", parseScaleDegree("3"))).toThrow(
      RangeError,
    );
    expect(() => diatonicTriad("minor", parseScaleDegree("3"))).toThrow(
      "3 is not a degree of minor; its degree 3 is b3",
    );
  });
});

describe("diatonicTriads", () => {
  // Worked out by hand from each mode's degrees; Luke's spec cases cover
  // major, minor, harmonic minor, dorian and mixolydian too.
  it.each([
    ["major", "I ii iii IV V vi vii°"],
    ["dorian", "i ii bIII IV v vi° bVII"],
    ["phrygian", "i bII bIII iv v° bVI bvii"],
    ["lydian", "I II iii #iv° V vi vii"],
    ["mixolydian", "I ii iii° IV v vi bVII"],
    ["minor", "i ii° bIII iv v bVI bVII"],
    ["locrian", "i° bII biii iv bV bVI bvii"],
    ["harmonic minor", "i ii° bIII+ iv V bVI vii°"],
    ["melodic minor", "i ii bIII+ IV V vi° vii°"],
  ] as const)("%s: %s", (mode, expected) => {
    expect(diatonicTriads(mode).map(formatRomanNumeral).join(" ")).toBe(
      expected,
    );
  });

  it("gives seven triads for every mode", () => {
    for (const mode of MODE_NAMES) {
      expect(diatonicTriads(mode)).toHaveLength(7);
    }
  });
});
