import { describe, expect, it } from "vitest";
import { ALL_PITCH_CLASSES, unlessUnspellable } from "./arbitraries.testutil";
import { pitchClassOfDegree } from "./degree-in-key";
import { formatKey, type Key, parseKey } from "./key";
import { generateMelody } from "./melody";
import { MELODY_PRESETS, melodySettings } from "./melody-presets";
import { MODE_NAMES, modeDegrees } from "./mode";
import { formatPitch, midiNumber, pitchClassOf } from "./pitch";
import { pitchClassesEqual } from "./pitch-class";
import {
  degreeAtPosition,
  nearestPosition,
  pitchAtPosition,
  pitchOfDegreeNear,
} from "./position";
import { scaleOfKey } from "./scale";
import {
  type DegreeNumber,
  formatScaleDegree,
  parseScaleDegree,
} from "./scale-degree";

const DEGREE_NUMBERS: readonly DegreeNumber[] = [1, 2, 3, 4, 5, 6, 7];

// Every key in every mode on the 21 everyday tonics whose scale can be spelled.
const KEYS: readonly Key[] = ALL_PITCH_CLASSES.filter(
  (tonic) => Math.abs(tonic.accidental) <= 1,
)
  .flatMap((tonic) => MODE_NAMES.map((mode): Key => ({ tonic, mode })))
  .filter((key) => unlessUnspellable(() => scaleOfKey(key)) !== undefined);

// The melody generator's limits: an octave below the tonic to two above.
const POSITIONS = Array.from({ length: 22 }, (_, index) => index - 7);

// A position's degree number, worked out here rather than taken from
// position.ts: 0 is 1, 6 is 7, 7 is 1 again, -1 is 7.
function numberAt(position: number): number {
  return (((position % 7) + 7) % 7) + 1;
}

describe("pitchAtPosition", () => {
  it.each([
    ["C major", 0, "C4"],
    ["C major", 7, "C5"],
    ["C major", 14, "C6"],
    ["C major", -1, "B3"],
    ["C major", -3, "G3"],
    ["C major", -7, "C3"],
    ["B major", 1, "C#4"], // the octave number changes at C
    ["F# major", 6, "E#5"],
    ["Db major", -3, "Ab3"],
    ["A minor", 2, "C4"], // b3, above an A3 tonic
    ["G major", -3, "D3"],
  ] as const)("in %s, position %i is %s", (key, position, pitch) => {
    expect(formatPitch(pitchAtPosition(parseKey(key), position))).toBe(pitch);
  });

  it("puts the tonic between G3 and F#4, as the generator and cadence do", () => {
    for (const key of KEYS) {
      const midi = midiNumber(pitchAtPosition(key, 0));
      expect(midi).toBeGreaterThanOrEqual(55);
      expect(midi).toBeLessThanOrEqual(66);
    }
  });

  // These loops collect readable problems and assert once at the end: an
  // expect per position would make them several times slower.
  it("spells each position as its degree in the key, every position higher than the last", () => {
    const problems: string[] = [];
    for (const key of KEYS) {
      for (const position of POSITIONS) {
        const pitch = pitchAtPosition(key, position);
        const degree = degreeAtPosition(key, position);
        const at = `${formatKey(key)}, position ${position}`;
        if (
          !pitchClassesEqual(
            pitchClassOf(pitch),
            pitchClassOfDegree(key, degree),
          )
        ) {
          problems.push(`${at}: ${formatPitch(pitch)} is not its degree`);
        }
        const above = pitchAtPosition(key, position + 1);
        if (midiNumber(above) <= midiNumber(pitch)) {
          problems.push(`${at}: the next position is not higher`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it("puts position + 7 an octave above, with the same spelling", () => {
    const problems: string[] = [];
    for (const key of KEYS) {
      for (const position of POSITIONS) {
        const pitch = pitchAtPosition(key, position);
        const octaveUp = pitchAtPosition(key, position + 7);
        const expected = formatPitch({ ...pitch, octave: pitch.octave + 1 });
        if (formatPitch(octaveUp) !== expected) {
          problems.push(
            `${formatKey(key)}, position ${position + 7}: ${formatPitch(octaveUp)}, not ${expected}`,
          );
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it("gives exactly the pitch and degree of every note the melody generator makes", () => {
    const problems: string[] = [];
    for (const keyName of ["C major", "B major", "F# major", "Db major"]) {
      for (const recipe of Object.values(MELODY_PRESETS)) {
        const settings = melodySettings(parseKey(keyName), recipe);
        for (let seed = 0; seed < 100; seed += 1) {
          for (const note of generateMelody(settings, seed).notes) {
            const pitch = formatPitch(
              pitchAtPosition(settings.key, note.position),
            );
            const degree = formatScaleDegree(
              degreeAtPosition(settings.key, note.position),
            );
            const expected = `${formatScaleDegree(note.degree)}:${formatPitch(note.pitch)}`;
            if (`${degree}:${pitch}` !== expected) {
              problems.push(
                `${keyName}, seed ${seed}, position ${note.position}: ${degree}:${pitch}, not ${expected}`,
              );
            }
          }
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it("rejects a position that is not a whole number", () => {
    expect(() => pitchAtPosition(parseKey("C major"), 1.5)).toThrow(
      new RangeError("A scale position must be a whole number, not 1.5"),
    );
  });
});

describe("degreeAtPosition", () => {
  it("is the mode's degree with the position's number, in every octave", () => {
    const problems: string[] = [];
    for (const key of KEYS) {
      const inMode = modeDegrees(key.mode).map(formatScaleDegree);
      for (const position of POSITIONS) {
        const degree = degreeAtPosition(key, position);
        if (
          degree.number !== numberAt(position) ||
          !inMode.includes(formatScaleDegree(degree))
        ) {
          problems.push(
            `${formatKey(key)}, position ${position}: ${formatScaleDegree(degree)}`,
          );
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it("names degrees relative to major: position 2 in A minor is b3", () => {
    expect(formatScaleDegree(degreeAtPosition(parseKey("A minor"), 2))).toBe(
      "b3",
    );
    expect(formatScaleDegree(degreeAtPosition(parseKey("A minor"), -5))).toBe(
      "b3",
    );
  });

  it("rejects a position that is not a whole number", () => {
    expect(() => degreeAtPosition(parseKey("C major"), Number.NaN)).toThrow(
      RangeError,
    );
  });
});

describe("nearestPosition", () => {
  it.each([
    [0, 1, 0],
    [0, 4, 3],
    [0, 5, -3], // the 5 below the tonic is nearer than the one above
    [7, 1, 7],
    [6, 1, 7],
    [-2, 5, -3],
    [-2, 2, 1],
    [-3, 6, -2],
  ] as const)("from position %i, degree %i is at %i", (from, degree, to) => {
    expect(nearestPosition(from, degree)).toBe(to);
  });

  it("is the one position with that degree within three steps, so never a tie", () => {
    for (let from = -14; from <= 21; from += 1) {
      for (const degree of DEGREE_NUMBERS) {
        const to = nearestPosition(from, degree);
        expect(numberAt(to)).toBe(degree);
        expect(Math.abs(to - from)).toBeLessThanOrEqual(3);
        // The same degree an octave either way is always further away.
        expect(Math.abs(to + 7 - from)).toBeGreaterThan(Math.abs(to - from));
        expect(Math.abs(to - 7 - from)).toBeGreaterThan(Math.abs(to - from));
      }
    }
  });

  it("rejects a position that is not a whole number, or a degree outside 1 to 7", () => {
    expect(() => nearestPosition(0.5, 1)).toThrow(RangeError);
    // A number from outside the type system, such as parsed input.
    const eight = Number("8");
    expect(() => nearestPosition(0, eight as DegreeNumber)).toThrow(
      new RangeError("A degree number must be 1 to 7, not 8"),
    );
  });
});

describe("pitchOfDegreeNear", () => {
  it("matches pitchAtPosition for every diatonic degree of a key", () => {
    for (const keyName of ["C major", "G major", "A minor", "F# major"]) {
      const key = parseKey(keyName);
      for (const degree of modeDegrees(key.mode)) {
        for (const reference of [-3, 0, 4, 7]) {
          expect(pitchOfDegreeNear(key, degree, reference)).toEqual(
            pitchAtPosition(key, nearestPosition(reference, degree.number)),
          );
        }
      }
    }
  });

  it.each([
    ["C major", "b3", 2, "Eb4"],
    ["C major", "#4", 3, "F#4"],
    ["C major", "b1", 0, "Cb4"],
    ["C major", "b1", 7, "Cb5"],
    ["A minor", "7", 0, "G#3"], // raised leading tone below the A3 tonic
    ["A minor", "b7", 0, "G3"],
    ["G major", "b7", -2, "F3"],
    ["F# major", "b3", 2, "A4"],
  ] as const)(
    "in %s, %s near position %i is %s",
    (key, degree, reference, expected) => {
      expect(
        formatPitch(
          pitchOfDegreeNear(parseKey(key), parseScaleDegree(degree), reference),
        ),
      ).toBe(expected);
    },
  );
});
