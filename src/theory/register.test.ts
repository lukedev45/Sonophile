import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { PROPERTY_RUNS, pitchClassArbitrary } from "./arbitraries.testutil";
import { formatPitch, midiNumber } from "./pitch";
import { parsePitchClass } from "./pitch-class";
import {
  BASS_LOWEST,
  pitchInOctaveFrom,
  TONIC_LOWEST,
  UPPER_HIGHEST,
  UPPER_LOWEST,
} from "./register";

describe("registers", () => {
  it("match the MIDI numbers in the briefs", () => {
    expect(BASS_LOWEST).toBe(40);
    expect(UPPER_LOWEST).toBe(52);
    expect(UPPER_HIGHEST).toBe(79);
    expect(TONIC_LOWEST).toBe(55);
  });
});

describe("pitchInOctaveFrom", () => {
  it.each([
    ["E", 40, "E2"],
    ["D#", 40, "D#3"],
    ["Eb", 40, "Eb3"],
    // The octave number follows the letter: Cb3 is MIDI 47, B#2 is MIDI 48.
    ["Cb", 40, "Cb3"],
    ["B#", 40, "B#2"],
    ["C", 60, "C4"],
    ["C", 61, "C5"],
    ["B#", 60, "B#3"],
    ["G", 55, "G3"],
    ["Gb", 55, "Gb4"],
    ["C", -12, "C-2"],
  ])("puts %s from MIDI %i at %s", (pitchClass, lowest, expected) => {
    expect(
      formatPitch(pitchInOctaveFrom(parsePitchClass(pitchClass), lowest)),
    ).toBe(expected);
  });

  it("always lands in the octave starting at the given MIDI number", () => {
    fc.assert(
      fc.property(
        pitchClassArbitrary,
        fc.integer({ min: -24, max: 140 }),
        (pitchClass, lowest) => {
          const pitch = pitchInOctaveFrom(pitchClass, lowest);
          expect(pitch.letter).toBe(pitchClass.letter);
          expect(pitch.accidental).toBe(pitchClass.accidental);
          expect(midiNumber(pitch)).toBeGreaterThanOrEqual(lowest);
          expect(midiNumber(pitch)).toBeLessThanOrEqual(lowest + 11);
        },
      ),
      PROPERTY_RUNS,
    );
  });
});
