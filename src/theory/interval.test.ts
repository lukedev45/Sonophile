import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { ACCIDENTALS } from "./accidental";
import {
  intervalArbitrary,
  PROPERTY_RUNS,
  pitchArbitrary,
  unlessUnspellable,
} from "./arbitraries.testutil";
import {
  describeInterval,
  formatInterval,
  intervalBetween,
  invertInterval,
  makeInterval,
  negateInterval,
  parseInterval,
  transposePitch,
  transposePitchClass,
} from "./interval";
import { letterAt } from "./letter";
import { midiNumber, parsePitch, pitchClassOf, staffPosition } from "./pitch";
import { parsePitchClass } from "./pitch-class";

const i = parseInterval;
const p = parsePitch;

describe("describeInterval", () => {
  it.each([
    ["M3", false, 3, "M"],
    ["-M3", true, 3, "M"],
    ["P1", false, 1, "P"],
    ["-A1", true, 1, "A"],
    ["d2", false, 2, "d"],
    ["-dd2", true, 2, "dd"],
    ["M9", false, 9, "M"],
    ["-P15", true, 15, "P"],
  ] as const)("%s", (name, descending, number, quality) => {
    expect(describeInterval(i(name))).toEqual({ descending, number, quality });
  });

  it("takes a unison's direction from its semitones", () => {
    expect(describeInterval({ steps: 0, semitones: -1 }).descending).toBe(true);
    expect(describeInterval({ steps: 0, semitones: 1 }).descending).toBe(false);
  });

  it("takes any other interval's direction from its letter steps", () => {
    // B#3 up to Cb4: one letter up, but a semitone down in sound.
    expect(describeInterval({ steps: 1, semitones: -1 })).toEqual({
      descending: false,
      number: 2,
      quality: "dd",
    });
  });
});

describe("makeInterval", () => {
  it("accepts doubly diminished and doubly augmented", () => {
    expect(makeInterval(2, 1)).toEqual({ steps: 2, semitones: 1 });
    expect(makeInterval(3, 7)).toEqual({ steps: 3, semitones: 7 });
  });

  it.each([
    [
      2,
      7,
      "An interval of 2 letter steps and 7 semitones is beyond doubly augmented",
    ],
    [
      2,
      0,
      "An interval of 2 letter steps and 0 semitones is beyond doubly diminished",
    ],
    [
      0,
      3,
      "An interval of 0 letter steps and 3 semitones is beyond doubly augmented",
    ],
    [
      -4,
      -4,
      "An interval of 4 letter steps and 4 semitones is beyond doubly diminished",
    ],
  ])("rejects %i steps and %i semitones", (steps, semitones, message) => {
    expect(() => makeInterval(steps, semitones)).toThrow(RangeError);
    expect(() => makeInterval(steps, semitones)).toThrow(message);
  });
  it("rejects non-integer steps or semitones", () => {
    expect(() => makeInterval(1.5, 2)).toThrow(RangeError);
    expect(() => makeInterval(0, 0.5)).toThrow(RangeError);
  });

  it("rejects out-of-range intervals in describeInterval too", () => {
    expect(() => describeInterval({ steps: 2, semitones: 7 })).toThrow(
      "An interval of 2 letter steps and 7 semitones is beyond doubly augmented",
    );
    expect(() => describeInterval({ steps: 2, semitones: 0 })).toThrow(
      "An interval of 2 letter steps and 0 semitones is beyond doubly diminished",
    );
  });
});

describe("intervalBetween", () => {
  it("rejects pitches further apart than doubly augmented allows", () => {
    expect(() => intervalBetween(p("Cbb4"), p("C##4"))).toThrow(RangeError);
  });
});

describe("transposePitch", () => {
  it("crosses the octave boundary at C", () => {
    expect(transposePitch(p("B3"), i("m2"))).toEqual(p("C4"));
    expect(transposePitch(p("C4"), i("-m2"))).toEqual(p("B3"));
    expect(transposePitch(p("C4"), i("-P8"))).toEqual(p("C3"));
  });

  it("handles compound intervals", () => {
    expect(transposePitch(p("C4"), i("M9"))).toEqual(p("D5"));
    expect(transposePitch(p("D5"), i("-M9"))).toEqual(p("C4"));
  });

  it("throws when the result would need a triple sharp, naming the pitch", () => {
    expect(() => transposePitch(p("G##4"), i("M7"))).toThrow(RangeError);
    expect(() => transposePitch(p("G##4"), i("M7"))).toThrow(
      "G##4 moved by M7 would be F with an accidental of 3 semitones; only up to a double sharp or double flat can be spelled",
    );
  });

  it("rejects an invalid raw interval even when the result could be spelled", () => {
    expect(() => transposePitch(p("Cbb4"), { steps: 0, semitones: 4 })).toThrow(
      RangeError,
    );
  });
});

describe("transposePitchClass", () => {
  it("keeps the spelling", () => {
    expect(transposePitchClass(parsePitchClass("C#"), i("M3"))).toEqual(
      parsePitchClass("E#"),
    );
    expect(transposePitchClass(parsePitchClass("C"), i("-A1"))).toEqual(
      parsePitchClass("Cb"),
    );
  });

  it("throws when the result would need a triple flat, naming the pitch class", () => {
    expect(() => transposePitchClass(parsePitchClass("Fbb"), i("m2"))).toThrow(
      "Fbb moved by m2 would be G with an accidental of -3 semitones; only up to a double sharp or double flat can be spelled",
    );
  });

  it("rejects an invalid raw interval even when the result could be spelled", () => {
    expect(() =>
      transposePitchClass(parsePitchClass("Cbb"), { steps: 0, semitones: 4 }),
    ).toThrow(RangeError);
  });

  it("agrees with transposePitch", () => {
    fc.assert(
      fc.property(pitchArbitrary, intervalArbitrary(), (pitch, interval) => {
        const fromPitch = unlessUnspellable(() =>
          pitchClassOf(transposePitch(pitch, interval)),
        );
        const fromClass = unlessUnspellable(() =>
          transposePitchClass(pitchClassOf(pitch), interval),
        );
        expect(fromClass).toEqual(fromPitch);
      }),
      PROPERTY_RUNS,
    );
  });
});

describe("negateInterval", () => {
  it("reverses the direction", () => {
    expect(formatInterval(negateInterval(i("M3")))).toBe("-M3");
    expect(formatInterval(negateInterval(i("-A1")))).toBe("A1");
  });

  it("leaves a perfect unison as 0 and 0, never -0", () => {
    const negated = negateInterval(i("P1"));
    expect(Object.is(negated.steps, 0)).toBe(true);
    expect(Object.is(negated.semitones, 0)).toBe(true);
  });
});

describe("invertInterval", () => {
  it.each([
    ["M3", "m6"],
    ["m6", "M3"],
    ["A4", "d5"],
    ["P5", "P4"],
    ["P1", "P8"],
    ["P8", "P1"],
    ["A1", "d8"],
    ["d8", "A1"],
    ["AA1", "dd8"],
    ["dd2", "AA7"],
    ["M9", "m7"],
    ["P15", "P1"],
    ["-M3", "-m6"],
    ["-A1", "-d8"],
    ["-d8", "-A1"],
    ["-P8", "P1"],
    // Wider than an octave, so the inversion goes the other way. Other
    // conventions call these diminished unisons; here a unison's direction
    // follows its semitones.
    ["A8", "-A1"],
    ["AA8", "-AA1"],
    ["-A8", "A1"],
  ])("%s inverts to %s", (name, expected) => {
    expect(formatInterval(invertInterval(i(name)))).toBe(expected);
  });

  it("gives a perfect unison as 0 and 0, never -0", () => {
    const inverted = invertInterval(i("-P8"));
    expect(Object.is(inverted.steps, 0)).toBe(true);
    expect(Object.is(inverted.semitones, 0)).toBe(true);
  });
});

describe("parseInterval", () => {
  it.each([
    ["M3", 2, 4],
    ["-M3", -2, -4],
    ["P1", 0, 0],
    ["A1", 0, 1],
    ["-A1", 0, -1],
    ["-AA1", 0, -2],
    ["d2", 1, 0],
    ["dd2", 1, -1],
    ["P8", 7, 12],
    ["d8", 7, 11],
    ["M9", 8, 14],
    ["AA4", 3, 7],
    ["dd5", 4, 5],
    ["-P22", -21, -36],
  ])("reads %s as %i steps and %i semitones", (name, steps, semitones) => {
    expect(i(name)).toEqual({ steps, semitones });
  });

  const quality = (found: string) =>
    `expected a quality (dd, d, m, P, M, A or AA) then a number, as in M3 or -P5, but the quality is ${JSON.stringify(found)}`;
  const number = "expected a number from 1 up after the quality, as in M3";

  it.each([
    ["", quality("")],
    ["3", quality("")],
    ["-", quality("")],
    ["X3", quality("X")],
    ["AAA4", quality("AAA")],
    ["Mm3", quality("Mm")],
    ["--M3", quality("-M")],
    [" M3", quality(" M")],
    ["M", number],
    ["M0", number],
    ["M03", number],
    ["M3x", number],
    ["M3 ", number],
    ["M99999999999999999", "the number is too large"],
    [`P${Number.MAX_SAFE_INTEGER}`, "the number is too large"],
    ["P3", "a 3 is major, minor, diminished or augmented, never perfect"],
    ["M5", "a 5 is perfect, diminished or augmented, never major or minor"],
    ["m1", "a 1 is perfect, diminished or augmented, never major or minor"],
    ["M12", "a 12 is perfect, diminished or augmented, never major or minor"],
    [
      "d1",
      "a unison cannot be diminished; a note lowered without changing its letter is a descending augmented unison, -A1",
    ],
    [
      "dd1",
      "a unison cannot be diminished; a note lowered without changing its letter is a descending augmented unison, -A1",
    ],
    ["-P1", "a perfect unison has no direction"],
  ])("rejects %j", (text, reason) => {
    expect(() => i(text)).toThrow(SyntaxError);
    expect(() => i(text)).toThrow(
      `Invalid interval ${JSON.stringify(text)}: ${reason}`,
    );
  });
});

// Every remaining case checks the brief's properties over random pitches and
// intervals. A failure prints fast-check's seed and path, which reproduce it:
// pass them back as { seed, path } in the fc.assert options.
describe("interval properties", () => {
  it("the interval from p to transpose(p, i) is i", () => {
    fc.assert(
      fc.property(pitchArbitrary, intervalArbitrary(), (pitch, interval) => {
        const moved = unlessUnspellable(() => transposePitch(pitch, interval));
        fc.pre(moved !== undefined);
        expect(intervalBetween(pitch, moved)).toEqual(interval);
      }),
      PROPERTY_RUNS,
    );
  });

  it("transposing by i and then by -i returns the original pitch, spelling included", () => {
    fc.assert(
      fc.property(pitchArbitrary, intervalArbitrary(), (pitch, interval) => {
        const moved = unlessUnspellable(() => transposePitch(pitch, interval));
        fc.pre(moved !== undefined);
        expect(transposePitch(moved, negateInterval(interval))).toEqual(pitch);
      }),
      PROPERTY_RUNS,
    );
  });

  it("interval(a, b) is the negation of interval(b, a)", () => {
    fc.assert(
      fc.property(pitchArbitrary, pitchArbitrary, (a, b) => {
        const forwards = unlessUnspellable(() => intervalBetween(a, b));
        fc.pre(forwards !== undefined);
        expect(intervalBetween(b, a)).toEqual(negateInterval(forwards));
      }),
      PROPERTY_RUNS,
    );
  });

  it("a simple interval and its inversion add up to an octave", () => {
    fc.assert(
      fc.property(intervalArbitrary(7), (interval) => {
        const inversion = invertInterval(interval);
        const octave = describeInterval(interval).descending
          ? { steps: -7, semitones: -12 }
          : { steps: 7, semitones: 12 };
        expect({
          steps: interval.steps + inversion.steps,
          semitones: interval.semitones + inversion.semitones,
        }).toEqual(octave);
      }),
      PROPERTY_RUNS,
    );
  });

  it("the MIDI number of transpose(p, i) is p's MIDI number plus i's semitones", () => {
    fc.assert(
      fc.property(pitchArbitrary, intervalArbitrary(), (pitch, interval) => {
        const moved = unlessUnspellable(() => transposePitch(pitch, interval));
        fc.pre(moved !== undefined);
        expect(midiNumber(moved)).toBe(midiNumber(pitch) + interval.semitones);
        expect(staffPosition(moved)).toBe(
          staffPosition(pitch) + interval.steps,
        );
      }),
      PROPERTY_RUNS,
    );
  });

  it("transposition throws only when no pitch within a double sharp or flat fits", () => {
    fc.assert(
      fc.property(pitchArbitrary, intervalArbitrary(), (pitch, interval) => {
        const moved = unlessUnspellable(() => transposePitch(pitch, interval));
        fc.pre(moved === undefined);
        const position = staffPosition(pitch) + interval.steps;
        const letter = letterAt(position);
        const octave = Math.floor(position / 7);
        const target = midiNumber(pitch) + interval.semitones;
        const candidates = ACCIDENTALS.map((accidental) =>
          midiNumber({ letter, accidental, octave }),
        );
        expect(candidates).not.toContain(target);
      }),
      PROPERTY_RUNS,
    );
  });

  it("parse(format(i)) is i", () => {
    fc.assert(
      fc.property(intervalArbitrary(), (interval) => {
        expect(parseInterval(formatInterval(interval))).toEqual(interval);
      }),
      PROPERTY_RUNS,
    );
  });
});
