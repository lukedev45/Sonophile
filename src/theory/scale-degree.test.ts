import { describe, expect, it } from "vitest";
import { ACCIDENTALS } from "./accidental";
import {
  type DegreeNumber,
  degreeInterval,
  formatScaleDegree,
  isDegreeNumber,
  parseScaleDegree,
  toDegreeNumber,
} from "./scale-degree";

const d = parseScaleDegree;
const NUMBERS: readonly DegreeNumber[] = [1, 2, 3, 4, 5, 6, 7];

describe("degree numbers", () => {
  it("run from 1 to 7", () => {
    expect(isDegreeNumber(1)).toBe(true);
    expect(isDegreeNumber(7)).toBe(true);
    expect(isDegreeNumber(0)).toBe(false);
    expect(isDegreeNumber(8)).toBe(false);
    expect(isDegreeNumber(2.5)).toBe(false);
  });

  it("are narrowed by toDegreeNumber, which rejects anything else", () => {
    expect(toDegreeNumber(4)).toBe(4);
    expect(() => toDegreeNumber(8)).toThrow(RangeError);
    expect(() => toDegreeNumber(0)).toThrow(
      "A degree number must be 1 to 7, not 0",
    );
  });
});

describe("degreeInterval", () => {
  it.each([
    ["1", 0, 0],
    ["3", 2, 4],
    ["b3", 2, 3],
    ["#4", 3, 6],
    ["b5", 4, 6],
    ["7", 6, 11],
    ["##7", 6, 13],
    // Lowering the tonic itself is a descending augmented unison.
    ["b1", 0, -1],
    ["bb1", 0, -2],
  ])("of %s is %i steps and %i semitones", (text, steps, semitones) => {
    expect(degreeInterval(d(text))).toEqual({ steps, semitones });
  });
});

describe("parseScaleDegree", () => {
  it("reads x as a double sharp", () => {
    expect(d("x4")).toEqual({ number: 4, alteration: 2 });
  });

  const shape =
    "expected an optional accidental then a number from 1 to 7, as in b3 or #4";

  it.each([
    ["", shape],
    ["b", shape],
    ["0", shape],
    ["8", shape],
    ["b33", shape],
    ["3b", shape],
    [" 3", shape],
    ["3 ", shape],
    ["###4", '"###" is not an accidental; use #, ##, x, b or bb'],
    ["#b3", '"#b" is not an accidental; use #, ##, x, b or bb'],
  ])("rejects %j: %s", (text, reason) => {
    expect(() => d(text)).toThrow(SyntaxError);
    expect(() => d(text)).toThrow(
      `Invalid scale degree ${JSON.stringify(text)}: ${reason}`,
    );
  });
});

describe("parseScaleDegree and formatScaleDegree", () => {
  it("round-trip all 35 degrees", () => {
    for (const number of NUMBERS) {
      for (const alteration of ACCIDENTALS) {
        const degree = { number, alteration };
        expect(d(formatScaleDegree(degree))).toEqual(degree);
      }
    }
  });

  it("write the accidental first", () => {
    expect(formatScaleDegree({ number: 3, alteration: -1 })).toBe("b3");
    expect(formatScaleDegree({ number: 4, alteration: 2 })).toBe("##4");
  });
});
