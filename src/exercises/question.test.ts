import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  checkMelodySettings,
  checkProgressionSettings,
  chordTones,
  createRandom,
  degreeOfPitchClass,
  formatKey,
  formatRomanNumeral,
  formatScaleDegree,
  MAX_SEED,
  melodySettings,
  MelodySettingsError,
  type MelodyRecipe,
  modeDegrees,
  parseKey,
  pitchClassOf,
  type ProgressionRecipe,
  progressionSettings,
  ProgressionSettingsError,
} from "@/theory";
import { harmonyAnswers } from "./harmony";
import { KEY_POOLS } from "./key-pool";
import {
  type HarmonyLevel,
  type Level,
  LEVELS,
  levelById,
  type MelodyLevel,
  UnknownLevelError,
} from "./levels";
import {
  type ExerciseQuestion,
  makeQuestion,
  QUESTION_GENERATOR_VERSION,
  questionForLevel,
} from "./question";

// These tests make over 100,000 questions. Alone they take a few seconds, but
// on a busy machine they can pass Vitest's default 5 s per-test limit, which
// is meant for quick unit tests. The limit only catches hangs; the assertions
// and run counts are unchanged.
const HEAVY = { timeout: 60_000 } as const;

const SEEDS_PER_KEY = 1000;

// A scale position's degree number, 1 to 7: position 0 is 1, 7 is 1 again,
// -1 is 7. Worked out here rather than taken from the theory module, so the
// checks below are independent of the code they check.
function degreeNumberAt(position: number): number {
  return (((position % 7) + 7) % 7) + 1;
}

function allows(list: readonly number[] | undefined, value: number): boolean {
  return list === undefined || list.includes(value);
}

// Every way a question can break its level's settings. Returns readable
// problems; an empty list means the question is good.
function questionProblems(level: Level, question: ExerciseQuestion): string[] {
  const problems: string[] = [];
  const name = `${level.id} seed ${question.seed}`;
  const fault = (problem: string) => problems.push(`${name}: ${problem}`);

  const keyNames = KEY_POOLS[level.keyPool].map(formatKey);
  if (question.levelId !== level.id) fault("wrong level id");
  if (question.generatorVersion !== QUESTION_GENERATOR_VERSION)
    fault("wrong generator version");
  if (!keyNames.includes(formatKey(question.key)))
    fault(`${formatKey(question.key)} is not in the key pool`);
  if (question.exercise !== level.exercise) fault("wrong exercise");

  if (level.exercise === "melody" && question.exercise === "melody") {
    const { melody } = level;
    if (question.items.length !== melody.length)
      fault(`has ${question.items.length} notes, not ${melody.length}`);
    if (question.answers.length !== question.items.length)
      fault("needs one answer per note");

    const mode = modeDegrees(question.key.mode);
    question.items.forEach((note, index) => {
      const at = `note ${index + 1}`;
      const { number, alteration } = note.degree;
      const expectedDegree = mode[number - 1];
      if (
        expectedDegree === undefined ||
        expectedDegree.alteration !== alteration
      ) {
        fault(
          `${at} is ${formatScaleDegree(note.degree)}, not in ${question.key.mode}`,
        );
      }
      if (!melody.degrees.includes(number))
        fault(`${at}'s degree is not allowed`);
      if (note.position < melody.range.low || note.position > melody.range.high)
        fault(`${at} is out of range`);
      if (degreeNumberAt(note.position) !== number)
        fault(`${at} is degree ${number} at position ${note.position}`);
      const expectedAnswer = formatScaleDegree(note.degree);
      if (question.answers[index] !== expectedAnswer)
        fault(
          `${at}'s answer is ${question.answers[index]}, not ${expectedAnswer}`,
        );
      const fromPitch = degreeOfPitchClass(
        question.key,
        pitchClassOf(note.pitch),
      );
      if (fromPitch.number !== number || fromPitch.alteration !== alteration)
        fault(`${at}'s pitch is degree ${formatScaleDegree(fromPitch)}`);
    });

    for (let index = 1; index < question.items.length; index += 1) {
      const before = question.items[index - 1];
      const after = question.items[index];
      if (before === undefined || after === undefined) continue;
      const move = after.position - before.position;
      if (Math.abs(move) > melody.maxMove) fault(`move ${index} is too large`);
      if (move === 0) fault(`note ${index + 1} repeats`);
    }

    const first = question.items[0];
    const last = question.items[question.items.length - 1];
    if (
      first !== undefined &&
      !allows(melody.startDegrees, first.degree.number)
    )
      fault("starts on a degree the level does not allow");
    if (last !== undefined && !allows(melody.endDegrees, last.degree.number))
      fault("ends on a degree the level does not allow");
  } else if (level.exercise === "harmony" && question.exercise === "harmony") {
    const { progression } = level;
    const vocabulary = harmonyAnswers(level);
    if (question.items.length !== progression.length)
      fault(`has ${question.items.length} chords, not ${progression.length}`);
    if (question.answers.length !== question.items.length)
      fault("needs one answer per chord");

    question.items.forEach((chord, index) => {
      const numeral = formatRomanNumeral(chord);
      if (!vocabulary.includes(numeral))
        fault(`chord ${index + 1} (${numeral}) is not in the vocabulary`);
      if (question.answers[index] !== numeral)
        fault(
          `chord ${index + 1}'s answer is ${question.answers[index]}, not ${numeral}`,
        );
      chordTones(question.key, chord);
    });

    for (let index = 1; index < question.items.length; index += 1) {
      if (
        progression.allowRepeats !== true &&
        question.answers[index] === question.answers[index - 1]
      ) {
        fault(`chord ${index + 1} repeats`);
      }
    }

    const first = question.answers[0];
    const last = question.answers.at(-1);
    if (
      first !== undefined &&
      progression.startChords !== undefined &&
      !progression.startChords.includes(first)
    ) {
      fault("starts on a chord the level does not allow");
    }
    if (
      last !== undefined &&
      progression.endChords !== undefined &&
      !progression.endChords.includes(last)
    ) {
      fault("ends on a chord the level does not allow");
    }
  }
  return problems;
}

// Questions for consecutive seeds from 0 until every key in the pool has come
// up at least `perKey` times. The key is drawn from the seed, so this is how
// every level is checked in every key through makeQuestion itself.
function questionsCoveringEveryKey(
  level: Level,
  perKey: number,
): ExerciseQuestion[] {
  const poolSize = KEY_POOLS[level.keyPool].length;
  const counts = new Map<string, number>();
  const questions: ExerciseQuestion[] = [];
  // About 14,000 seeds are enough; the limit stops a broken key draw from
  // looping forever.
  for (let seed = 0; seed < 100_000; seed += 1) {
    const question = makeQuestion(level.id, seed);
    questions.push(question);
    const key = formatKey(question.key);
    counts.set(key, (counts.get(key) ?? 0) + 1);
    if (
      counts.size === poolSize &&
      [...counts.values()].every((count) => count >= perKey)
    ) {
      return questions;
    }
  }
  throw new Error(`${level.id} never reached ${perKey} questions in every key`);
}

describe("makeQuestion: every level in every key", () => {
  for (const level of LEVELS) {
    it(
      `${level.id} obeys its settings in all 12 keys, at least ${SEEDS_PER_KEY} seeds each`,
      HEAVY,
      () => {
        const questions = questionsCoveringEveryKey(level, SEEDS_PER_KEY);
        const problems = questions.flatMap((question) =>
          questionProblems(level, question),
        );
        // At most the first few, so a broken level does not print thousands.
        expect(problems.slice(0, 5)).toEqual([]);
      },
    );
  }
});

describe("makeQuestion: determinism", () => {
  it("gives the same question for the same level and seed", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...LEVELS.map((level) => level.id)),
        fc.integer({ min: 0, max: MAX_SEED }),
        (levelId, seed) => {
          expect(makeQuestion(levelId, seed)).toEqual(
            makeQuestion(levelId, seed),
          );
        },
      ),
      { numRuns: 1000 },
    );
  });

  it("returns the level id, the seed and the generator version", () => {
    const question = makeQuestion("melody-major-5", 42);
    expect(question.levelId).toBe("melody-major-5");
    expect(question.seed).toBe(42);
    expect(question.generatorVersion).toBe(QUESTION_GENERATOR_VERSION);
  });

  it("gives each expected answer as the note's degree, ignoring octave", () => {
    // Level 1 has the tonic at positions 0 and 7; both are answered "1".
    const tonics = Array.from({ length: 200 }, (_, seed) =>
      makeQuestion("melody-major-1", seed),
    ).filter(
      (question) =>
        question.exercise === "melody" && question.answers[0] === "1",
    );
    const positions = new Set(
      tonics.map((question) =>
        question.exercise === "melody"
          ? question.items[0]?.position
          : undefined,
      ),
    );
    expect(positions).toEqual(new Set([0, 7]));
  });
});

describe("makeQuestion: how keys and notes are drawn", () => {
  it("does not tie the first note to the key", () => {
    // The key and the melody must not share their first random number. If
    // they did, every C major question in level 3 would be the low tonic.
    const inC = Array.from({ length: 2400 }, (_, seed) =>
      makeQuestion("melody-major-3", seed),
    ).filter((question) => formatKey(question.key) === "C major");
    const answers = new Set(inC.map((question) => question.answers[0]));
    expect(answers).toEqual(new Set(["1", "2", "3", "4", "5", "6", "7"]));
  });

  it(
    "gives each allowed degree evenly in one-note levels (major, minor and modes), tonic included",
    HEAVY,
    () => {
      // Range 0 to 7 holds the tonic twice. Picking by position would make 1
      // the answer half the time in level 1, so the degree is drawn first.
      const cases = [
        { id: "melody-major-1", expected: ["1", "3", "5"] },
        { id: "melody-major-2", expected: ["1", "2", "3", "4", "5"] },
        { id: "melody-major-3", expected: ["1", "2", "3", "4", "5", "6", "7"] },
        { id: "melody-minor-1", expected: ["1", "b3", "5"] },
        { id: "melody-minor-2", expected: ["1", "2", "b3", "4", "5"] },
        {
          id: "melody-minor-3",
          expected: ["1", "2", "b3", "4", "5", "b6", "b7"],
        },
        {
          id: "melody-dorian-1",
          expected: ["1", "2", "b3", "4", "5", "6", "b7"],
        },
        {
          id: "melody-mixolydian-1",
          expected: ["1", "2", "3", "4", "5", "6", "b7"],
        },
        {
          id: "melody-lydian-1",
          expected: ["1", "2", "3", "#4", "5", "6", "7"],
        },
        {
          id: "melody-phrygian-1",
          expected: ["1", "b2", "b3", "4", "5", "b6", "b7"],
        },
      ] as const;
      for (const { id, expected } of cases) {
        const counts = new Map<string, number>();
        const total = 12_000;
        for (let seed = 0; seed < total; seed += 1) {
          const [answer = ""] = makeQuestion(id, seed).answers;
          counts.set(answer, (counts.get(answer) ?? 0) + 1);
        }
        const fair = total / expected.length;
        expect([...counts.keys()].sort()).toEqual([...expected].sort());
        for (const [degree, count] of counts) {
          expect(
            Math.abs(count - fair),
            `${id}, degree ${degree}`,
          ).toBeLessThan(fair / 10);
        }
      }
    },
  );

  it(
    "gives each allowed chord evenly in single-chord harmony levels",
    HEAVY,
    () => {
      const cases = [
        { id: "harmony-major-1", expected: ["I", "IV", "V"] },
        { id: "harmony-major-2", expected: ["I", "IV", "V", "vi"] },
        { id: "harmony-major-3", expected: ["I", "ii", "IV", "V", "vi"] },
        {
          id: "harmony-major-4",
          expected: ["I", "ii", "iii", "IV", "V", "vi"],
        },
        { id: "harmony-minor-1", expected: ["i", "iv", "V"] },
        { id: "harmony-minor-2", expected: ["i", "iv", "V", "bVI"] },
        { id: "harmony-minor-3", expected: ["i", "iv", "V", "bVI", "bVII"] },
        {
          id: "harmony-minor-4",
          expected: ["i", "bIII", "iv", "V", "bVI", "bVII"],
        },
      ] as const;
      for (const { id, expected } of cases) {
        const counts = new Map<string, number>();
        const total = 12_000;
        for (let seed = 0; seed < total; seed += 1) {
          const [answer = ""] = makeQuestion(id, seed).answers;
          counts.set(answer, (counts.get(answer) ?? 0) + 1);
        }
        const fair = total / expected.length;
        expect([...counts.keys()].sort()).toEqual([...expected].sort());
        for (const [chord, count] of counts) {
          expect(Math.abs(count - fair), `${id}, chord ${chord}`).toBeLessThan(
            fair / 10,
          );
        }
      }
    },
  );

  it("ignores the largest move in one-note levels", () => {
    const level = levelById("melody-major-3");
    if (level.exercise !== "melody") throw new Error("Expected melody level");
    const wide: MelodyLevel = {
      ...level,
      melody: { ...level.melody, maxMove: 7 },
    };
    for (let seed = 0; seed < 1000; seed += 1) {
      expect(questionForLevel(wide, seed)).toEqual(
        questionForLevel(level, seed),
      );
    }
  });
});

function testLevel(melody: MelodyRecipe): MelodyLevel {
  return {
    id: "test-level",
    skillId: "melody-major",
    exercise: "melody",
    mode: "major",
    keyPool: "major",
    name: "Test level",
    sessionLength: 10,
    melody,
  };
}

function testHarmonyLevel(progression: ProgressionRecipe): HarmonyLevel {
  return {
    id: "test-harmony",
    skillId: "harmony-major",
    exercise: "harmony",
    keyPool: "major",
    name: "Test harmony",
    sessionLength: 10,
    progression,
  };
}

function thrownBy(make: () => unknown): unknown {
  try {
    make();
  } catch (error) {
    return error;
  }
  return undefined;
}

describe("makeQuestion: the even degree draw in one-note levels", () => {
  function answersOver100Seeds(level: Level): Set<string | undefined> {
    return new Set(
      Array.from(
        { length: 100 },
        (_, seed) => questionForLevel(level, seed).answers[0],
      ),
    );
  }

  it("draws only degrees the start and end filters both allow", () => {
    const level = testLevel({
      length: 1,
      degrees: [1, 2, 3, 4, 5, 6, 7],
      range: { low: 0, high: 7 },
      maxMove: 1,
      startDegrees: [3, 5, 6],
      endDegrees: [5, 6, 7],
    });
    expect(answersOver100Seeds(level)).toEqual(new Set(["5", "6"]));
  });

  it("draws only degrees that have a note in the range", () => {
    // 7 is position 6 or -1, both outside 0 to 5.
    const level = testLevel({
      length: 1,
      degrees: [1, 7],
      range: { low: 0, high: 5 },
      maxMove: 1,
    });
    expect(answersOver100Seeds(level)).toEqual(new Set(["1"]));
  });

  it("applies the even degree draw to altered degrees in minor keys", () => {
    const level: Level = {
      ...testLevel({
        length: 1,
        degrees: [1, 3, 6, 7],
        range: { low: 0, high: 7 },
        maxMove: 1,
      }),
      skillId: "melody-minor",
      mode: "minor",
      keyPool: "minor",
    };
    expect(answersOver100Seeds(level)).toEqual(
      new Set(["1", "b3", "b6", "b7"]),
    );
  });
});

describe("makeQuestion: settings that cannot be satisfied", () => {
  it("throw a typed MelodySettingsError, the same for every seed", () => {
    // Steps only, but 1, 3 and 5 are never a step apart.
    const level = testLevel({
      length: 3,
      degrees: [1, 3, 5],
      range: { low: 0, high: 7 },
      maxMove: 1,
    });
    const message =
      "Repeats are not allowed, and no two different allowed notes in the range are within 1 scale step of each other and a tonal (not augmented or diminished) interval apart";
    for (const seed of [0, 1, 2, MAX_SEED]) {
      const error = thrownBy(() => questionForLevel(level, seed));
      expect(error).toBeInstanceOf(MelodySettingsError);
      expect(error).toMatchObject({ problem: "no-valid-move", message });
    }
  });

  it("are found before any random draw, so nothing is retried", () => {
    // checkMelodySettings takes no seed and draws nothing, yet throws the same
    // error: the settings are rejected up front, not after failed attempts.
    const level = testLevel({
      length: 3,
      degrees: [1, 3, 5],
      range: { low: 0, high: 7 },
      maxMove: 1,
    });
    const unseeded = thrownBy(() =>
      checkMelodySettings(melodySettings(parseKey("C major"), level.melody)),
    );
    // This problem's message does not name the key, so any seed's key will do.
    const seeded = thrownBy(() => questionForLevel(level, 0));
    expect(unseeded).toBeInstanceOf(MelodySettingsError);
    expect(seeded).toEqual(unseeded);
  });

  it("include a one-note level with no allowed degree in its range", () => {
    const level = testLevel({
      length: 1,
      degrees: [7],
      range: { low: 0, high: 5 },
      maxMove: 1,
    });
    const error = thrownBy(() => questionForLevel(level, 1));
    expect(error).toBeInstanceOf(MelodySettingsError);
    expect(error).toMatchObject({ problem: "no-allowed-note-in-range" });
  });

  it("throws a typed ProgressionSettingsError for impossible harmony settings", () => {
    const level = testHarmonyLevel({
      length: 2,
      chords: ["I", "IV", "V"],
      startChords: ["I"],
      endChords: ["I"],
    });
    const unseeded = thrownBy(() =>
      checkProgressionSettings(
        progressionSettings(parseKey("C major"), level.progression),
      ),
    );
    expect(unseeded).toBeInstanceOf(ProgressionSettingsError);
    for (const seed of [0, 1, MAX_SEED]) {
      const error = thrownBy(() => questionForLevel(level, seed));
      expect(error).toBeInstanceOf(ProgressionSettingsError);
      expect(error).toMatchObject({ problem: "no-complete-progression" });
    }
  });

  it("include an unknown level id, which throws an UnknownLevelError", () => {
    expect(() => makeQuestion("melody-major-0", 1)).toThrow(UnknownLevelError);
  });

  it("include an invalid seed, which throws a RangeError", () => {
    expect(() => makeQuestion("melody-major-1", -1)).toThrow(RangeError);
    expect(() => makeQuestion("melody-major-1", MAX_SEED + 1)).toThrow(
      RangeError,
    );
  });
});

describe("questionForLevel", () => {
  it("is what makeQuestion uses for the level with that id", () => {
    for (const level of LEVELS) {
      expect(questionForLevel(level, 7)).toEqual(makeQuestion(level.id, 7));
    }
  });

  it("draws the key first, from the level's named key pool", () => {
    // The first draw of the seed's stream picks the key by its index in the
    // pool, so the key can be predicted without generating the melody.
    const level = levelById("melody-major-7");
    const pool = KEY_POOLS[level.keyPool];
    for (let seed = 0; seed < 100; seed += 1) {
      const index = createRandom(seed).int(0, pool.length - 1);
      expect(questionForLevel(level, seed).key).toEqual(pool[index]);
    }
  });
});
