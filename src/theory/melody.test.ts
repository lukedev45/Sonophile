import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { ALL_PITCH_CLASSES, unlessUnspellable } from "./arbitraries.testutil";
import { degreeOfPitchClass } from "./degree-in-key";
import { describeInterval, intervalBetween } from "./interval";
import { type Key, parseKey } from "./key";
import {
  checkMelodySettings,
  generateMelody,
  type Melody,
  MELODY_GENERATOR_VERSION,
  MELODY_LIMITS,
  type MelodySettings,
  MelodySettingsError,
  type MelodySettingsProblem,
} from "./melody";
import { describeMelody } from "./melody-goldens";
import {
  MELODY_PRESETS,
  type MelodyRecipe,
  melodySettings,
} from "./melody-presets";
import { MODE_NAMES } from "./mode";
import { midiNumber, pitchClassOf } from "./pitch";
import { MAX_SEED } from "./random";
import { scaleOfKey } from "./scale";
import { type DegreeNumber, formatScaleDegree } from "./scale-degree";

const RUNS = { numRuns: 1000 } as const;

// These tests generate thousands of phrases. Alone they take about a second,
// but on a busy machine they can pass Vitest's default 5 s per-test limit,
// which is meant for quick unit tests. The limit only catches hangs; the
// assertions and run counts are unchanged.
const HEAVY = { timeout: 30_000 } as const;
const ALL: readonly DegreeNumber[] = [1, 2, 3, 4, 5, 6, 7];

function settings(key: string, recipe: MelodyRecipe): MelodySettings {
  return melodySettings(parseKey(key), recipe);
}

const sameDegree = (
  a: { number: number; alteration: number },
  b: { number: number; alteration: number },
) => a.number === b.number && a.alteration === b.alteration;

// Every way a phrase can break the brief's rules, checked independently of
// melody.ts. Returns readable problems; an empty list means the phrase is good.
function melodyProblems(settings: MelodySettings, melody: Melody): string[] {
  const problems: string[] = [];
  const { notes } = melody;
  const name = describeMelody(melody);
  const fault = (problem: string) => problems.push(`${name}: ${problem}`);
  const allowed = (
    list: MelodySettings["degrees"] | undefined,
    note: Melody["notes"][number],
  ) =>
    list === undefined ||
    list.some((degree) => sameDegree(degree, note.degree));

  if (melody.version !== MELODY_GENERATOR_VERSION) fault("wrong version");
  if (melody.key !== settings.key) fault("wrong key");
  // 1. The requested length.
  if (notes.length !== settings.length) fault(`has ${notes.length} notes`);
  notes.forEach((note, index) => {
    // 2. Every degree is allowed.
    if (!allowed(settings.degrees, note))
      fault(`note ${index + 1}'s degree is not allowed`);
    // 3. Every note is in the range.
    if (
      note.position < settings.range.low ||
      note.position > settings.range.high
    ) {
      fault(`note ${index + 1} is out of range`);
    }
    // The degree is the one the theory module gives for the spelled pitch.
    const fromPitch = degreeOfPitchClass(
      settings.key,
      pitchClassOf(note.pitch),
    );
    if (!sameDegree(fromPitch, note.degree)) {
      fault(
        `note ${index + 1} is ${formatScaleDegree(note.degree)} but its pitch is ${formatScaleDegree(fromPitch)}`,
      );
    }
    // The tonic sits between G3 and F#4.
    if (
      note.position === 0 &&
      (midiNumber(note.pitch) < 55 || midiNumber(note.pitch) > 66)
    ) {
      fault("the tonic is outside G3..F#4");
    }
  });
  // 6. Start and end degrees.
  const first = notes[0];
  const last = notes.at(-1);
  if (first !== undefined && !allowed(settings.startDegrees, first))
    fault("bad start degree");
  if (last !== undefined && !allowed(settings.endDegrees, last))
    fault("bad end degree");

  for (let index = 1; index < notes.length; index += 1) {
    const before = notes[index - 1];
    const after = notes[index];
    if (before === undefined || after === undefined) continue;
    const move = after.position - before.position;
    // 4. No move larger than the maximum.
    if (Math.abs(move) > settings.maxMove) fault(`move ${index} is too large`);
    // 5. No immediate repeats unless allowed.
    if (move === 0 && settings.allowRepeats !== true)
      fault(`note ${index + 1} repeats`);
    // Higher positions are higher pitches.
    if (
      Math.sign(midiNumber(after.pitch) - midiNumber(before.pitch)) !==
      Math.sign(move)
    ) {
      fault(`move ${index} goes the wrong way in pitch`);
    }
    // 7. No augmented or diminished melodic interval.
    const { quality } = describeInterval(
      intervalBetween(before.pitch, after.pitch),
    );
    if (!["P", "M", "m"].includes(quality))
      fault(`move ${index} is ${quality}`);
    // 8. After a leap larger than a third, the next move goes back.
    const previous = notes[index - 2];
    if (previous !== undefined) {
      const leap = before.position - previous.position;
      if (Math.abs(leap) >= 3 && Math.sign(move) !== -Math.sign(leap)) {
        fault(`move ${index} does not go back after a leap`);
      }
    }
  }
  return problems;
}

// Keys in every mode on the 21 everyday tonics.
const KEYS: readonly Key[] = ALL_PITCH_CLASSES.filter(
  (tonic) => Math.abs(tonic.accidental) <= 1,
)
  .flatMap((tonic) => MODE_NAMES.map((mode): Key => ({ tonic, mode })))
  .filter((key) => unlessUnspellable(() => scaleOfKey(key)) !== undefined);

const degreeSet = fc.subarray([...ALL], { minLength: 1 });

// Random settings within the limits. Many are unsatisfiable; the properties
// below skip those, and a separate test checks they are rejected properly.
const settingsArbitrary: fc.Arbitrary<MelodySettings> = fc
  .record({
    key: fc.constantFrom(...KEYS),
    length: fc.integer({ min: 1, max: 8 }),
    degrees: degreeSet,
    low: fc.integer({ min: -7, max: 7 }),
    span: fc.integer({ min: 0, max: 10 }),
    maxMove: fc.integer({ min: 1, max: 7 }),
    start: fc.option(degreeSet, { nil: undefined }),
    end: fc.option(degreeSet, { nil: undefined }),
    allowRepeats: fc.boolean(),
  })
  .map((drawn) => {
    const within = (list: readonly DegreeNumber[] | undefined) =>
      list?.filter((number) => drawn.degrees.includes(number));
    const start = within(drawn.start);
    const end = within(drawn.end);
    return melodySettings(drawn.key, {
      length: drawn.length,
      degrees: drawn.degrees,
      range: { low: drawn.low, high: drawn.low + drawn.span },
      maxMove: drawn.maxMove,
      startDegrees: start?.length === 0 ? undefined : start,
      endDegrees: end?.length === 0 ? undefined : end,
      allowRepeats: drawn.allowRepeats,
    });
  });

function satisfiable(value: MelodySettings): boolean {
  try {
    checkMelodySettings(value);
    return true;
  } catch (error) {
    if (error instanceof MelodySettingsError) return false;
    throw error;
  }
}

const seedArbitrary = fc.integer({ min: 0, max: MAX_SEED });

describe("generateMelody: properties over random valid settings and seeds", () => {
  it("gives the same phrase for the same inputs", HEAVY, () => {
    fc.assert(
      fc.property(settingsArbitrary, seedArbitrary, (value, seed) => {
        fc.pre(satisfiable(value));
        expect(generateMelody(value, seed)).toEqual(
          generateMelody(value, seed),
        );
      }),
      RUNS,
    );
  });

  it(
    "obeys every hard rule, and each note's degree matches its pitch",
    HEAVY,
    () => {
      fc.assert(
        fc.property(settingsArbitrary, seedArbitrary, (value, seed) => {
          fc.pre(satisfiable(value));
          expect(melodyProblems(value, generateMelody(value, seed))).toEqual(
            [],
          );
        }),
        RUNS,
      );
    },
  );
});

describe("generateMelody: the brief's acceptance checks", () => {
  it(
    "makes steps at least half of all moves in 1,000 six-note phrases",
    HEAVY,
    () => {
      // All seven degrees, range 0 to 7, moves of up to four steps.
      const value = settings("C major", {
        length: 6,
        degrees: ALL,
        range: { low: 0, high: 7 },
        maxMove: 4,
      });
      let moves = 0;
      let steps = 0;
      for (let seed = 0; seed < 1000; seed += 1) {
        const { notes } = generateMelody(value, seed);
        expect(
          melodyProblems(value, { key: value.key, version: 1, notes }),
        ).toEqual([]);
        for (let index = 1; index < notes.length; index += 1) {
          const move =
            (notes[index]?.position ?? 0) - (notes[index - 1]?.position ?? 0);
          moves += 1;
          if (Math.abs(move) === 1) steps += 1;
        }
      }
      expect(moves).toBe(5000);
      // The PR description reports the exact share.
      expect(steps / moves).toBeGreaterThanOrEqual(0.5);
    },
  );

  it("gives three different phrases for seeds 1, 2 and 3 with setting C", () => {
    const value = settings("C major", MELODY_PRESETS.C);
    const phrases = [1, 2, 3].map((seed) =>
      describeMelody(generateMelody(value, seed)),
    );
    expect(new Set(phrases).size).toBe(3);
  });
});

function expectProblem(
  value: MelodySettings,
  problem: MelodySettingsProblem,
  message: string,
) {
  let thrown: unknown;
  try {
    generateMelody(value, 1);
  } catch (error) {
    thrown = error;
  }
  expect(thrown).toBeInstanceOf(MelodySettingsError);
  expect(thrown).toMatchObject({
    name: "MelodySettingsError",
    problem,
    message,
  });
  expect(() => checkMelodySettings(value)).toThrow(message);
}

describe("generateMelody: unsatisfiable settings throw a typed error saying why", () => {
  it("degree 1 only, two notes, no repeats", () => {
    expectProblem(
      settings("C major", {
        length: 2,
        degrees: [1],
        range: { low: 0, high: 7 },
        maxMove: 4,
      }),
      "no-valid-move",
      "Repeats are not allowed, and no two different allowed notes in the range are within 4 scale steps of each other and a tonal (not augmented or diminished) interval apart",
    );
  });

  it("degrees 1, 3 and 5 with steps only", () => {
    expectProblem(
      settings("C major", {
        length: 3,
        degrees: [1, 3, 5],
        range: { low: 0, high: 7 },
        maxMove: 1,
      }),
      "no-valid-move",
      "Repeats are not allowed, and no two different allowed notes in the range are within 1 scale step of each other and a tonal (not augmented or diminished) interval apart",
    );
  });

  it("a range containing no allowed degree", () => {
    expectProblem(
      settings("C major", {
        length: 3,
        degrees: [1],
        range: { low: 1, high: 6 },
        maxMove: 2,
      }),
      "no-allowed-note-in-range",
      "No allowed degree falls between scale positions 1 and 6",
    );
  });

  it("an end degree that is not allowed", () => {
    expectProblem(
      {
        ...settings("C major", MELODY_PRESETS.A),
        endDegrees: parseKeyDegrees("C major", [7]),
      },
      "end-degree-not-allowed",
      "The end degree 7 is not one of the allowed degrees",
    );
  });

  it("a start degree that is not allowed", () => {
    expectProblem(
      {
        ...settings("C major", MELODY_PRESETS.A),
        startDegrees: parseKeyDegrees("C major", [6]),
      },
      "start-degree-not-allowed",
      "The start degree 6 is not one of the allowed degrees",
    );
  });

  it("a degree that is not in the key", () => {
    const minor = parseKey("A minor");
    expectProblem(
      {
        ...melodySettings(minor, MELODY_PRESETS.A),
        degrees: parseKeyDegrees("C major", [3]),
      },
      "degree-not-in-key",
      "3 is not in A minor; its degree 3 is b3",
    );
  });

  it("no way to start and still reach the end", () => {
    // Start and end on 1, two notes, no repeats, and 1 is the only note in reach.
    expectProblem(
      settings("C major", {
        length: 2,
        degrees: [1, 2],
        range: { low: 0, high: 1 },
        maxMove: 1,
        startDegrees: [1],
        endDegrees: [1],
      }),
      "no-complete-phrase",
      "No 2-note phrase in C major fits these settings: every way of starting on an allowed note runs out of valid moves before reaching an end degree",
    );
  });

  const base = settings("C major", MELODY_PRESETS.B);
  it.each([
    [
      { length: 0 },
      "The length must be a whole number of notes from 1 to 8, not 0",
    ],
    [
      { length: 9 },
      "The length must be a whole number of notes from 1 to 8, not 9",
    ],
    [
      { length: 2.5 },
      "The length must be a whole number of notes from 1 to 8, not 2.5",
    ],
    [
      { range: { low: -8, high: 7 } },
      "The range must be whole scale positions from -7 to 14, lowest first, not -8 to 7",
    ],
    [
      { range: { low: 0, high: 15 } },
      "The range must be whole scale positions from -7 to 14, lowest first, not 0 to 15",
    ],
    [
      { range: { low: 5, high: 4 } },
      "The range must be whole scale positions from -7 to 14, lowest first, not 5 to 4",
    ],
    [
      { maxMove: 0 },
      "The largest move must be a whole number of scale steps from 1 to 7, not 0",
    ],
    [
      { maxMove: 8 },
      "The largest move must be a whole number of scale steps from 1 to 7, not 8",
    ],
    [{ degrees: [] }, "At least one degree must be allowed"],
    [
      { startDegrees: [] },
      "No start degrees are given; leave them out to allow any allowed degree",
    ],
    [
      { endDegrees: [] },
      "No end degrees are given; leave them out to allow any allowed degree",
    ],
  ] as const)("rejects %o", (change, message) => {
    expectProblem({ ...base, ...change }, "invalid-setting", message);
  });

  it("rejects an invalid seed with a RangeError", () => {
    expect(() => generateMelody(base, -1)).toThrow(RangeError);
  });
});

function parseKeyDegrees(key: string, numbers: DegreeNumber[]) {
  return melodySettings(parseKey(key), {
    ...MELODY_PRESETS.B,
    degrees: numbers,
  }).degrees;
}

describe("generateMelody: details", () => {
  it("repeats a note only when repeats are allowed", () => {
    const value = settings("C major", {
      length: 3,
      degrees: [1],
      range: { low: 0, high: 0 },
      maxMove: 1,
      allowRepeats: true,
    });
    expect(describeMelody(generateMelody(value, 5))).toBe("1:C4 1:C4 1:C4");
  });

  it("gives a single note for a length of 1, respecting start and end degrees", () => {
    const value = settings("G major", {
      length: 1,
      degrees: ALL,
      range: { low: 0, high: 7 },
      maxMove: 2,
      startDegrees: [3, 5],
      endDegrees: [5],
    });
    expect(describeMelody(generateMelody(value, 9))).toBe("5:D4");
  });

  it("spells every pitch by transposing the tonic: the 2nd above B3 is C#4", () => {
    const value = settings("B major", {
      length: 2,
      degrees: [1, 2],
      range: { low: 0, high: 1 },
      maxMove: 1,
      startDegrees: [1],
    });
    expect(describeMelody(generateMelody(value, 3))).toBe("1:B3 2:C#4");
  });

  it("uses positions below the tonic and an octave above", () => {
    const value = settings("C major", {
      length: 2,
      degrees: [5],
      range: { low: -3, high: 4 },
      maxMove: 7,
      startDegrees: [5],
    });
    const phrase = describeMelody(generateMelody(value, 1));
    expect(["5:G3 5:G4", "5:G4 5:G3"]).toContain(phrase);
  });

  it("uses large moves when allowed", () => {
    // Degrees 1 and 6 in C major, moves up to a sixth: C4 up to A4 is 5 steps.
    const value = settings("C major", {
      length: 2,
      degrees: [1, 6],
      range: { low: 0, high: 5 },
      maxMove: 5,
      startDegrees: [1],
      endDegrees: [6],
    });
    expect(describeMelody(generateMelody(value, 2))).toBe("1:C4 6:A4");
  });

  it("knows its limits", () => {
    expect(MELODY_LIMITS).toEqual({
      shortest: 1,
      longest: 8,
      lowestPosition: -7,
      highestPosition: 14,
      largestMove: 7,
    });
  });
});
