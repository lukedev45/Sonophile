import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { PROPERTY_RUNS, pitchArbitrary } from "./arbitraries.testutil";
import {
  formatPitch,
  midiNumber,
  parsePitch,
  pitchClassOf,
  pitchesEnharmonic,
  pitchesEqual,
  staffPosition,
} from "./pitch";

const p = parsePitch;

describe("midiNumber", () => {
  it("covers the whole MIDI range, C-1 to G9", () => {
    expect(midiNumber(p("C-1"))).toBe(0);
    expect(midiNumber(p("G9"))).toBe(127);
  });

  it("puts Cb-1 below MIDI 0 rather than wrapping", () => {
    expect(midiNumber(p("Cb-1"))).toBe(-1);
  });
});

describe("staffPosition", () => {
  it("counts letter steps above C0, ignoring accidentals", () => {
    expect(staffPosition(p("C0"))).toBe(0);
    expect(staffPosition(p("B#3"))).toBe(27);
    expect(staffPosition(p("C4"))).toBe(28);
    expect(staffPosition(p("Cb4"))).toBe(28);
    expect(staffPosition(p("B-1"))).toBe(-1);
  });
});

describe("pitchClassOf", () => {
  it("drops the octave", () => {
    expect(pitchClassOf(p("F#4"))).toEqual({ letter: "F", accidental: 1 });
  });
});

describe("equality and enharmonic equivalence", () => {
  it("treat B#3 and C4 as the same sound but different pitches", () => {
    expect(pitchesEqual(p("B#3"), p("C4"))).toBe(false);
    expect(pitchesEnharmonic(p("B#3"), p("C4"))).toBe(true);
  });

  it("tell octaves apart", () => {
    expect(pitchesEqual(p("C4"), p("C5"))).toBe(false);
    expect(pitchesEnharmonic(p("C4"), p("C5"))).toBe(false);
  });

  it("tell accidentals apart", () => {
    expect(pitchesEqual(p("C4"), p("C#4"))).toBe(false);
  });

  it("treat the same spelling and octave as equal", () => {
    expect(pitchesEqual(p("B#3"), p("B#3"))).toBe(true);
  });
});

describe("parsePitch", () => {
  it("reads negative octaves and x for a double sharp", () => {
    expect(p("Cb-1")).toEqual({ letter: "C", accidental: -1, octave: -1 });
    expect(p("Fx4")).toEqual({ letter: "F", accidental: 2, octave: 4 });
  });

  it.each([
    ["", "it is empty"],
    ["4C", 'expected a capital letter A to G at the start, not "4"'],
    ["C###4", '"###" is not an accidental; use #, ##, x, b or bb'],
    ["C", "missing the octave number, as in C4"],
    ["C#", "missing the octave number, as in C4"],
    ["C 4", '" 4" is not an octave number'],
    ["C4.5", '"4.5" is not an octave number'],
    ["C04", '"04" is not an octave number'],
    ["C-0", '"-0" is not an octave number'],
    ["C+4", '"+4" is not an octave number'],
    ["C4 ", '"4 " is not an octave number'],
    ["C99999999999999999", "the octave number is too large"],
    [`C${Number.MAX_SAFE_INTEGER}`, "the octave number is too large"],
    [`C-${Number.MAX_SAFE_INTEGER}`, "the octave number is too large"],
  ])("rejects %j: %s", (text, reason) => {
    expect(() => p(text)).toThrow(SyntaxError);
    expect(() => p(text)).toThrow(
      `Invalid pitch ${JSON.stringify(text)}: ${reason}`,
    );
  });
});

describe("parsePitch and formatPitch", () => {
  it("parse(format(pitch)) is the pitch", () => {
    fc.assert(
      fc.property(pitchArbitrary, (pitch) => {
        expect(parsePitch(formatPitch(pitch))).toEqual(pitch);
      }),
      PROPERTY_RUNS,
    );
  });
});
