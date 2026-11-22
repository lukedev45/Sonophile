// Runs Luke's specification cases from spec-cases.ts against the public API.
// Each case is compared as text in the AGENTS.md notation, so a failure shows
// the expected and actual spellings side by side. Categories 7 and 8 (triads
// and numerals) belong to Brief 1.2 and are wired in there.

import { describe, expect, it } from "vitest";
import {
  degreeOfPitchClass,
  formatInterval,
  formatPitch,
  formatPitchClass,
  formatScaleDegree,
  intervalBetween,
  midiNumber,
  parseInterval,
  parseKey,
  parsePitch,
  parsePitchClass,
  parseScaleDegree,
  pitchClassOfDegree,
  scaleOfKey,
  transposePitch,
} from "./index";
import {
  degreeInKey,
  degreeOfNote,
  intervalBetween as intervalBetweenCases,
  pitchToMidi,
  scaleOfKey as scaleOfKeyCases,
  transposition,
} from "./spec-cases";

describe("Luke's spec, 1: pitch to MIDI number", () => {
  for (const [pitch, expected] of pitchToMidi) {
    it(`${pitch} is MIDI ${expected}`, () => {
      expect(midiNumber(parsePitch(pitch))).toBe(expected);
    });
  }
});

describe("Luke's spec, 2: spelled scale of a key", () => {
  for (const [key, expected] of scaleOfKeyCases) {
    it(`${key} is ${expected}`, () => {
      const scale = scaleOfKey(parseKey(key)).map(formatPitchClass);
      expect(scale.join(" ")).toBe(expected);
    });
  }
});

describe("Luke's spec, 3: pitch class of a degree in a key", () => {
  for (const [key, degree, expected] of degreeInKey) {
    it(`${degree} in ${key} is ${expected}`, () => {
      const pitchClass = pitchClassOfDegree(
        parseKey(key),
        parseScaleDegree(degree),
      );
      expect(formatPitchClass(pitchClass)).toBe(expected);
    });
  }
});

describe("Luke's spec, 4: degree of a pitch class in a key", () => {
  for (const [key, pitchClass, expected] of degreeOfNote) {
    it(`${pitchClass} in ${key} is ${expected}`, () => {
      const degree = degreeOfPitchClass(
        parseKey(key),
        parsePitchClass(pitchClass),
      );
      expect(formatScaleDegree(degree)).toBe(expected);
    });
  }
});

describe("Luke's spec, 5: interval between two pitches", () => {
  for (const [from, to, expected] of intervalBetweenCases) {
    it(`${from} to ${to} is ${expected}`, () => {
      const interval = intervalBetween(parsePitch(from), parsePitch(to));
      expect(formatInterval(interval)).toBe(expected);
    });
  }
});

describe("Luke's spec, 6: transposition of a pitch by an interval", () => {
  for (const [pitch, interval, expected] of transposition) {
    it(`${pitch} moved by ${interval} is ${expected}`, () => {
      const result = transposePitch(parsePitch(pitch), parseInterval(interval));
      expect(formatPitch(result)).toBe(expected);
    });
  }
});
