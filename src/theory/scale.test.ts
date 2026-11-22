import { describe, expect, it } from "vitest";
import {
  ALL_PITCH_CLASSES,
  SINGLE_ACCIDENTAL_PITCH_CLASSES,
  unlessUnspellable,
} from "./arbitraries.testutil";
import { pitchClassOfDegree } from "./degree-in-key";
import { type Key, parseKey } from "./key";
import { MODE_NAMES, type ModeName } from "./mode";
import { chroma, formatPitchClass, type PitchClass } from "./pitch-class";
import { scaleOfKey } from "./scale";
import { toDegreeNumber } from "./scale-degree";

function spelled(scale: readonly PitchClass[]): string {
  return scale.map(formatPitchClass).join(" ");
}

describe("scaleOfKey", () => {
  // Checked by hand. Luke's spec cases cover more keys; these cover every mode.
  it.each([
    ["C major", "C D E F G A B"],
    ["C dorian", "C D Eb F G A Bb"],
    ["C phrygian", "C Db Eb F G Ab Bb"],
    ["C lydian", "C D E F# G A B"],
    ["C mixolydian", "C D E F G A Bb"],
    ["C minor", "C D Eb F G Ab Bb"],
    ["C locrian", "C Db Eb F Gb Ab Bb"],
    ["C harmonic minor", "C D Eb F G Ab B"],
    ["C melodic minor", "C D Eb F G A B"],
    ["D# harmonic minor", "D# E# F# G# A# B C##"],
    ["Cbb major", "Cbb Dbb Ebb Fbb Gbb Abb Bbb"],
  ])("%s is %s", (key, expected) => {
    expect(spelled(scaleOfKey(parseKey(key)))).toBe(expected);
  });

  it("throws when a note would need a triple sharp", () => {
    // G## major's seventh would be F###.
    expect(() => scaleOfKey(parseKey("G## major"))).toThrow(RangeError);
  });

  it("spells every mode on all 21 single-sharp, single-flat and natural tonics", () => {
    for (const tonic of SINGLE_ACCIDENTAL_PITCH_CLASSES) {
      for (const mode of MODE_NAMES) {
        expect(() => scaleOfKey({ tonic, mode })).not.toThrow();
      }
    }
  });
});

// The major-scale tonics whose scales can be spelled with at most double
// sharps or flats: all 21 single-accidental tonics, plus a few double ones
// such as Cbb. The properties below run over all of them.
const SPELLABLE_MAJOR_KEYS: readonly Key[] = ALL_PITCH_CLASSES.map(
  (tonic): Key => ({ tonic, mode: "major" }),
).filter((key) => unlessUnspellable(() => scaleOfKey(key)) !== undefined);

describe("major scale properties", () => {
  it("covers at least the 21 everyday tonics", () => {
    expect(SPELLABLE_MAJOR_KEYS.length).toBeGreaterThanOrEqual(21);
  });

  it("every major scale has seven different letters", () => {
    for (const key of SPELLABLE_MAJOR_KEYS) {
      const letters = scaleOfKey(key).map((pitchClass) => pitchClass.letter);
      expect(new Set(letters).size).toBe(7);
    }
  });

  it("every major scale steps W W H W W W H, back to the tonic", () => {
    for (const key of SPELLABLE_MAJOR_KEYS) {
      const chromas = scaleOfKey(key).map(chroma);
      const steps = chromas.map((value, index) => {
        const next = chromas[(index + 1) % 7] ?? Number.NaN;
        return (next - value + 12) % 12;
      });
      expect(steps).toEqual([2, 2, 1, 2, 2, 2, 1]);
    }
  });

  it("the mode on each degree of a major key has exactly that key's notes", () => {
    // Major on 1, dorian on 2, phrygian on 3 and so on up to locrian on 7:
    // D dorian has the notes of C major. The order is checked too, as a
    // rotation of the major scale starting on that degree.
    const modesByDegree: readonly ModeName[] = [
      "major",
      "dorian",
      "phrygian",
      "lydian",
      "mixolydian",
      "minor",
      "locrian",
    ];
    for (const key of SPELLABLE_MAJOR_KEYS) {
      const major = spelled(scaleOfKey(key)).split(" ");
      modesByDegree.forEach((mode, index) => {
        const tonic = pitchClassOfDegree(key, {
          number: toDegreeNumber(index + 1),
          alteration: 0,
        });
        const rotated = [...major.slice(index), ...major.slice(0, index)];
        expect(spelled(scaleOfKey({ tonic, mode }))).toBe(rotated.join(" "));
      });
    }
  });
});
