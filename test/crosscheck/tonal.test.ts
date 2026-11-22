// Cross-checks src/theory against tonal (https://github.com/tonaljs/tonal), an
// independent, widely used music theory library, over every pitch and interval
// in a bounded range. tonal is a dev dependency used only here; lint stops it
// being imported anywhere in src/.
//
// tonal writes intervals number first ("3M", "-1A"); src/theory writes them
// quality first ("M3", "-A1"). Otherwise the two agree on conventions, including
// that C#4 down to C4 is a descending augmented unison. Where src/theory throws
// because a result would need a triple sharp or flat, or an interval would be
// beyond doubly augmented or diminished, tonal returns that spelling, so the
// check is that tonal's answer is indeed out of range.

import { Interval as TonalInterval, Note as TonalNote } from "tonal";
import { describe, expect, it } from "vitest";
import {
  formatInterval,
  formatPitch,
  type Interval,
  intervalBetween,
  LETTERS,
  type Pitch,
  parseInterval,
  transposePitch,
} from "@/theory";

const ACCIDENTALS = [-2, -1, 0, 1, 2] as const;

function pitchesInOctaves(low: number, high: number): readonly Pitch[] {
  const pitches: Pitch[] = [];
  for (let octave = low; octave <= high; octave += 1) {
    for (const letter of LETTERS) {
      for (const accidental of ACCIDENTALS) {
        pitches.push({ letter, accidental, octave });
      }
    }
  }
  return pitches;
}

// Every interval name from a unison to a double octave (P15), each quality from
// doubly diminished to doubly augmented, in both directions. Unisons are never
// diminished, and a perfect unison has no direction.
function allIntervalNames(): readonly string[] {
  const names: string[] = ["P1", "A1", "AA1", "-A1", "-AA1"];
  for (let number = 2; number <= 15; number += 1) {
    const simple = (number - 1) % 7;
    const perfect = simple === 0 || simple === 3 || simple === 4;
    const qualities = perfect
      ? ["dd", "d", "P", "A", "AA"]
      : ["dd", "d", "m", "M", "A", "AA"];
    for (const quality of qualities) {
      names.push(`${quality}${number}`, `-${quality}${number}`);
    }
  }
  return names;
}

function toTonalName(name: string): string {
  const match = /^(-?)([dmPMA]+)([0-9]+)$/.exec(name);
  if (match === null) {
    throw new Error(`Not an interval name: ${name}`);
  }
  const [, sign = "", quality = "", number = ""] = match;
  return `${sign}${number}${quality}`;
}

function fromTonalName(name: string): string {
  const match = /^(-?)([0-9]+)([dmPMA]+)$/.exec(name);
  if (match === null) {
    throw new Error(`Not a tonal interval name: ${name}`);
  }
  const [, sign = "", number = "", quality = ""] = match;
  return `${sign}${quality}${number}`;
}

function unlessRangeError<T>(calculate: () => T): T | undefined {
  try {
    return calculate();
  } catch (error) {
    if (error instanceof RangeError) {
      return undefined;
    }
    throw error;
  }
}

describe("cross-check against tonal", () => {
  const intervalNames = allIntervalNames();

  it("covers every interval name up to P15", () => {
    // 5 unisons, then per number: 5 or 6 qualities, each in both directions.
    expect(intervalNames).toHaveLength(161);
  });

  it("transposes every pitch from octave 1 to 6 by every interval up to P15 as tonal does", () => {
    const pitches = pitchesInOctaves(1, 6);
    let compared = 0;
    let outOfRange = 0;
    for (const pitch of pitches) {
      const name = formatPitch(pitch);
      for (const intervalName of intervalNames) {
        const interval = parseInterval(intervalName);
        const ours = unlessRangeError(() => transposePitch(pitch, interval));
        const theirs = TonalNote.transpose(name, toTonalName(intervalName));
        if (ours === undefined) {
          outOfRange += 1;
          expect(theirs, `${name} by ${intervalName}`).toMatch(/#{3,}|b{3,}/);
        } else {
          compared += 1;
          expect(formatPitch(ours), `${name} by ${intervalName}`).toBe(theirs);
        }
      }
    }
    expect(compared + outOfRange).toBe(210 * 161);
    expect(compared).toBeGreaterThan(outOfRange);
  });

  it("names the interval between every pair of pitches from octave 3 to 5 as tonal does", () => {
    const pitches = pitchesInOctaves(3, 5);
    let compared = 0;
    let outOfRange = 0;
    for (const from of pitches) {
      for (const to of pitches) {
        const label = `${formatPitch(from)} to ${formatPitch(to)}`;
        const ours: Interval | undefined = unlessRangeError(() =>
          intervalBetween(from, to),
        );
        const theirs = TonalInterval.distance(
          formatPitch(from),
          formatPitch(to),
        );
        if (ours === undefined) {
          outOfRange += 1;
          expect(theirs, label).toMatch(/[0-9](A{3,}|d{3,})$/);
        } else {
          compared += 1;
          expect(formatInterval(ours), label).toBe(fromTonalName(theirs));
        }
      }
    }
    expect(compared + outOfRange).toBe(105 * 105);
    expect(compared).toBeGreaterThan(outOfRange);
  });
});
