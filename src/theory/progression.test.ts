import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { type Chord, chordTones, diatonicTriads } from "./chord";
import { type Key, parseKey } from "./key";
import {
  checkProgressionSettings,
  generateProgression,
  type Progression,
  PROGRESSION_GENERATOR_VERSION,
  PROGRESSION_LIMITS,
  type ProgressionSettings,
  ProgressionSettingsError,
  type ProgressionSettingsProblem,
} from "./progression";
import { progressionSettings } from "./progression-presets";
import { MAX_SEED } from "./random";
import { formatRomanNumeral, parseRomanNumeral } from "./roman-numeral";

const RUNS = { numRuns: 1000 } as const;

const MAJOR_CHORDS = ["I", "ii", "iii", "IV", "V", "vi"].map(parseRomanNumeral);

function chordKey(chord: Chord): string {
  return formatRomanNumeral(chord);
}

function progressionProblems(
  settings: ProgressionSettings,
  progression: Progression,
): string[] {
  const problems: string[] = [];
  const { chords } = progression;
  const name = chords.map(formatRomanNumeral).join(" ");
  const fault = (problem: string) => problems.push(`${name}: ${problem}`);
  const allowedKeys = new Set(settings.chords.map(chordKey));
  const startKeys =
    settings.startChords === undefined
      ? undefined
      : new Set(settings.startChords.map(chordKey));
  const endKeys =
    settings.endChords === undefined
      ? undefined
      : new Set(settings.endChords.map(chordKey));

  if (progression.version !== PROGRESSION_GENERATOR_VERSION)
    fault("wrong version");
  if (progression.key !== settings.key) fault("wrong key");
  if (chords.length !== settings.length) fault(`has ${chords.length} chords`);

  chords.forEach((chord, index) => {
    if (!allowedKeys.has(chordKey(chord))) {
      fault(`chord ${index + 1} (${chordKey(chord)}) is not allowed`);
    }
    // Every generated chord must be spellable in the key.
    chordTones(settings.key, chord);
  });

  const first = chords[0];
  const last = chords.at(-1);
  if (
    first !== undefined &&
    startKeys !== undefined &&
    !startKeys.has(chordKey(first))
  ) {
    fault("bad start chord");
  }
  if (
    last !== undefined &&
    endKeys !== undefined &&
    !endKeys.has(chordKey(last))
  ) {
    fault("bad end chord");
  }

  for (let index = 1; index < chords.length; index += 1) {
    const before = chords[index - 1];
    const after = chords[index];
    if (
      before !== undefined &&
      after !== undefined &&
      settings.allowRepeats !== true &&
      chordKey(before) === chordKey(after)
    ) {
      fault(`chord ${index + 1} repeats`);
    }
  }
  return problems;
}

const KEYS: readonly Key[] = [
  "C major",
  "G major",
  "F# major",
  "Db major",
  "Eb major",
  "A minor",
  "G# minor",
  "Eb minor",
  "D dorian",
].map(parseKey);

const chordSubset = fc.subarray(MAJOR_CHORDS, { minLength: 1 });

const settingsArbitrary: fc.Arbitrary<ProgressionSettings> = fc
  .record({
    key: fc.constantFrom(...KEYS),
    length: fc.integer({
      min: PROGRESSION_LIMITS.shortest,
      max: PROGRESSION_LIMITS.longest,
    }),
    chords: chordSubset,
    start: fc.option(chordSubset, { nil: undefined }),
    end: fc.option(chordSubset, { nil: undefined }),
    allowRepeats: fc.boolean(),
  })
  .map((drawn) => {
    const allowed = new Set(drawn.chords.map(chordKey));
    const within = (list: readonly Chord[] | undefined) =>
      list?.filter((chord) => allowed.has(chordKey(chord)));
    const startChords = within(drawn.start);
    const endChords = within(drawn.end);
    return {
      key: drawn.key,
      length: drawn.length,
      chords: drawn.chords,
      startChords: startChords?.length === 0 ? undefined : startChords,
      endChords: endChords?.length === 0 ? undefined : endChords,
      allowRepeats: drawn.allowRepeats,
    };
  });

function satisfiable(settings: ProgressionSettings): boolean {
  try {
    checkProgressionSettings(settings);
    return true;
  } catch (error) {
    if (error instanceof ProgressionSettingsError) return false;
    throw error;
  }
}

const seedArbitrary = fc.integer({ min: 0, max: MAX_SEED });

function expectProblem(
  settings: ProgressionSettings,
  problem: ProgressionSettingsProblem,
): ProgressionSettingsError {
  let caught: unknown;
  try {
    checkProgressionSettings(settings);
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(ProgressionSettingsError);
  if (!(caught instanceof ProgressionSettingsError)) {
    throw new Error("Expected ProgressionSettingsError");
  }
  expect(caught.name).toBe("ProgressionSettingsError");
  expect(caught.problem).toBe(problem);
  expect(caught.message.trim()).not.toBe("");

  // generateProgression rejects with the exact same error before any draw.
  let fromGenerate: unknown;
  try {
    generateProgression(settings, 1);
  } catch (error) {
    fromGenerate = error;
  }
  expect(fromGenerate).toEqual(caught);
  return caught;
}

describe("generateProgression: properties over random valid settings and seeds", () => {
  it("gives the same progression for the same inputs", () => {
    fc.assert(
      fc.property(settingsArbitrary, seedArbitrary, (settings, seed) => {
        fc.pre(satisfiable(settings));
        expect(generateProgression(settings, seed)).toEqual(
          generateProgression(settings, seed),
        );
      }),
      RUNS,
    );
  });

  it("obeys length, allowed chords, start/end constraints and repeat rules", () => {
    fc.assert(
      fc.property(settingsArbitrary, seedArbitrary, (settings, seed) => {
        fc.pre(satisfiable(settings));
        const progression = generateProgression(settings, seed);
        expect(progressionProblems(settings, progression)).toEqual([]);
      }),
      RUNS,
    );
  });

  it("never hangs on any random settings: either succeeds or throws ProgressionSettingsError", () => {
    fc.assert(
      fc.property(settingsArbitrary, seedArbitrary, (settings, seed) => {
        try {
          const progression = generateProgression(settings, seed);
          expect(progressionProblems(settings, progression)).toEqual([]);
        } catch (error) {
          expect(error).toBeInstanceOf(ProgressionSettingsError);
        }
      }),
      RUNS,
    );
  });
});

describe("generateProgression: exact behaviour and fairness", () => {
  it("draws chords evenly for single-chord progressions and avoids skew from duplicate entries", () => {
    const key = parseKey("C major");
    const withDuplicates: ProgressionSettings = {
      key,
      length: 1,
      chords: ["I", "I", "IV", "V"].map(parseRomanNumeral),
    };
    const counts = new Map<string, number>();
    const total = 6000;
    for (let seed = 0; seed < total; seed += 1) {
      const [chord] = generateProgression(withDuplicates, seed).chords;
      const numeral = chord ? formatRomanNumeral(chord) : "";
      counts.set(numeral, (counts.get(numeral) ?? 0) + 1);
    }
    expect([...counts.keys()].sort()).toEqual(["I", "IV", "V"]);
    const fair = total / 3;
    for (const [numeral, count] of counts) {
      expect(Math.abs(count - fair), numeral).toBeLessThan(fair / 10);
    }
  });

  it("produces only feasible progressions when start and end constrain the middle", () => {
    // 4 chords from I, IV, V starting and ending on I with no repeats:
    // only I IV V I and I V IV I are possible.
    const settings = progressionSettings(parseKey("C major"), {
      length: 4,
      chords: ["I", "IV", "V"],
      startChords: ["I"],
      endChords: ["I"],
    });
    const seen = new Set<string>();
    for (let seed = 0; seed < 200; seed += 1) {
      seen.add(
        generateProgression(settings, seed)
          .chords.map(formatRomanNumeral)
          .join(" "),
      );
    }
    expect(seen).toEqual(new Set(["I IV V I", "I V IV I"]));
  });

  it("allows back-to-back repeats when allowRepeats is true", () => {
    const settings = progressionSettings(parseKey("C major"), {
      length: 4,
      chords: ["I"],
      allowRepeats: true,
    });
    expect(
      generateProgression(settings, 1).chords.map(formatRomanNumeral),
    ).toEqual(["I", "I", "I", "I"]);
  });

  it("supports borrowed chords and minor keys", () => {
    const settings = progressionSettings(parseKey("G# minor"), {
      length: 4,
      chords: ["i", "iv", "V", "bVII"],
      startChords: ["i"],
    });
    const progression = generateProgression(settings, 7);
    expect(progressionProblems(settings, progression)).toEqual([]);
    // Also works with a mode's diatonic triads directly.
    const dorian = generateProgression(
      {
        key: parseKey("D dorian"),
        length: 4,
        chords: diatonicTriads("dorian"),
      },
      7,
    );
    expect(dorian.chords).toHaveLength(4);
  });
});

describe("generateProgression: impossible settings throw ProgressionSettingsError before any draw", () => {
  const cMajor = parseKey("C major");

  it("rejects the brief's two-chord start/end I example with no repeats", () => {
    const settings = progressionSettings(cMajor, {
      length: 2,
      chords: ["I", "IV", "V"],
      startChords: ["I"],
      endChords: ["I"],
    });
    expectProblem(settings, "no-complete-progression");
  });

  it("rejects a single-chord setting with disjoint start and end chords", () => {
    const settings = progressionSettings(cMajor, {
      length: 1,
      chords: ["I", "IV", "V"],
      startChords: ["I"],
      endChords: ["V"],
    });
    expectProblem(settings, "no-complete-progression");
  });

  it("rejects a chord that cannot be spelled in the key", () => {
    // In G# major, #II+ has root A## and third C### (impossible: triple sharp).
    const error = expectProblem(
      {
        key: parseKey("G# major"),
        length: 2,
        chords: [parseRomanNumeral("I"), parseRomanNumeral("#II+")],
      },
      "chord-not-spellable",
    );
    expect(error.message).toContain("#II+");
    expect(error.message).toContain("G# major");
  });

  it("rejects invalid lengths outside 1 to 8", () => {
    for (const length of [0, -1, 9, 2.5, Number.NaN]) {
      expectProblem(
        { key: cMajor, length, chords: MAJOR_CHORDS },
        "invalid-setting",
      );
    }
  });

  it("rejects empty chord, startChords or endChords lists", () => {
    expectProblem({ key: cMajor, length: 1, chords: [] }, "invalid-setting");
    expectProblem(
      { key: cMajor, length: 2, chords: MAJOR_CHORDS, startChords: [] },
      "invalid-setting",
    );
    expectProblem(
      { key: cMajor, length: 2, chords: MAJOR_CHORDS, endChords: [] },
      "invalid-setting",
    );
  });

  it("rejects start or end chords that are not in the allowed chords", () => {
    expectProblem(
      progressionSettings(cMajor, {
        length: 3,
        chords: ["I", "IV", "V"],
        startChords: ["vi"],
      }),
      "start-chord-not-allowed",
    );
    expectProblem(
      progressionSettings(cMajor, {
        length: 3,
        chords: ["I", "IV", "V"],
        endChords: ["ii"],
      }),
      "end-chord-not-allowed",
    );
  });

  it("rejects multi-chord progressions with only one distinct chord when repeats are off", () => {
    expectProblem(
      {
        key: cMajor,
        length: 2,
        chords: [parseRomanNumeral("I"), parseRomanNumeral("I")],
      },
      "no-valid-move",
    );
  });

  it("throws a RangeError for an invalid seed", () => {
    const valid = progressionSettings(cMajor, {
      length: 3,
      chords: ["I", "IV", "V"],
    });
    expect(() => generateProgression(valid, -1)).toThrow(RangeError);
    expect(() => generateProgression(valid, MAX_SEED + 1)).toThrow(RangeError);
  });
});
