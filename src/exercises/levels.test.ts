import { describe, expect, it } from "vitest";
import {
  checkMelodySettings,
  checkProgressionSettings,
  formatKey,
  melodySettings,
  progressionSettings,
} from "@/theory";
import { KEY_POOLS } from "./key-pool";
import {
  LEVELS,
  levelById,
  SESSION_LENGTH,
  SKILLS,
  UnknownLevelError,
} from "./levels";

const ALL = [1, 2, 3, 4, 5, 6, 7];

const EXPECTED_RECIPES = [
  {
    length: 1,
    degrees: [1, 3, 5],
    range: { low: 0, high: 7 },
    maxMove: 1,
  },
  {
    length: 1,
    degrees: [1, 2, 3, 4, 5],
    range: { low: 0, high: 7 },
    maxMove: 1,
  },
  {
    length: 1,
    degrees: ALL,
    range: { low: 0, high: 7 },
    maxMove: 1,
  },
  {
    length: 2,
    degrees: ALL,
    range: { low: 0, high: 7 },
    maxMove: 1,
    startDegrees: [1, 3, 5],
  },
  {
    length: 3,
    degrees: ALL,
    range: { low: 0, high: 7 },
    maxMove: 1,
    startDegrees: [1, 3, 5],
  },
  {
    length: 4,
    degrees: ALL,
    range: { low: 0, high: 7 },
    maxMove: 1,
    endDegrees: [1],
  },
  {
    length: 5,
    degrees: ALL,
    range: { low: 0, high: 7 },
    maxMove: 2,
  },
  {
    length: 5,
    degrees: ALL,
    range: { low: -3, high: 7 },
    maxMove: 4,
  },
];

const EXPECTED_HARMONY_RECIPES = [
  { length: 1, chords: ["I", "IV", "V"] },
  { length: 1, chords: ["I", "IV", "V", "vi"] },
  { length: 1, chords: ["I", "ii", "IV", "V", "vi"] },
  { length: 1, chords: ["I", "ii", "iii", "IV", "V", "vi"] },
  { length: 3, chords: ["I", "IV", "V"], startChords: ["I"] },
  { length: 4, chords: ["I", "IV", "V"], startChords: ["I"] },
  { length: 4, chords: ["I", "IV", "V", "vi"], startChords: ["I"] },
  { length: 4, chords: ["I", "ii", "IV", "V", "vi"], startChords: ["I"] },
  {
    length: 4,
    chords: ["I", "ii", "iii", "IV", "V", "vi"],
    startChords: ["I"],
  },
];

const EXPECTED_MINOR_HARMONY_RECIPES = [
  { length: 1, chords: ["i", "iv", "V"] },
  { length: 1, chords: ["i", "iv", "V", "bVI"] },
  { length: 1, chords: ["i", "iv", "V", "bVI", "bVII"] },
  { length: 1, chords: ["i", "bIII", "iv", "V", "bVI", "bVII"] },
  { length: 3, chords: ["i", "iv", "V"], startChords: ["i"] },
  { length: 4, chords: ["i", "iv", "V"], startChords: ["i"] },
  { length: 4, chords: ["i", "iv", "V", "bVI"], startChords: ["i"] },
  { length: 4, chords: ["i", "iv", "V", "bVI", "bVII"], startChords: ["i"] },
  {
    length: 4,
    chords: ["i", "bIII", "iv", "V", "bVI", "bVII"],
    startChords: ["i"],
  },
];

const EXPECTED_MODAL_RECIPES = [
  {
    length: 1,
    degrees: ALL,
    range: { low: 0, high: 7 },
    maxMove: 1,
  },
  {
    length: 4,
    degrees: ALL,
    range: { low: 0, high: 7 },
    maxMove: 1,
    endDegrees: [1],
  },
  {
    length: 5,
    degrees: ALL,
    range: { low: 0, high: 7 },
    maxMove: 2,
  },
];

describe("LEVELS", () => {
  it("keeps the 8 major melody levels and reuses their recipes for minor", () => {
    // The tables in the Phase 2 and Phase 3 briefs. Single notes have no moves,
    // so their largest move is 1, which has no effect (see question.test.ts).
    // Repeats are left out, which means off.
    const melodyLevels = LEVELS.filter((level) => level.exercise === "melody");
    const major = melodyLevels.filter(
      (level) => level.skillId === "melody-major",
    );
    const minor = melodyLevels.filter(
      (level) => level.skillId === "melody-minor",
    );

    expect(
      major.map(
        ({ id, skillId, exercise, mode, keyPool, sessionLength, melody }) => ({
          id,
          skillId,
          exercise,
          mode,
          keyPool,
          sessionLength,
          melody,
        }),
      ),
    ).toEqual(
      EXPECTED_RECIPES.map((melody, index) => ({
        id: `melody-major-${index + 1}`,
        skillId: "melody-major",
        exercise: "melody",
        mode: "major",
        keyPool: "major",
        sessionLength: 10,
        melody,
      })),
    );

    expect(
      minor.map(
        ({ id, skillId, exercise, mode, keyPool, sessionLength, melody }) => ({
          id,
          skillId,
          exercise,
          mode,
          keyPool,
          sessionLength,
          melody,
        }),
      ),
    ).toEqual(
      EXPECTED_RECIPES.map((melody, index) => ({
        id: `melody-minor-${index + 1}`,
        skillId: "melody-minor",
        exercise: "melody",
        mode: "minor",
        keyPool: "minor",
        sessionLength: 10,
        melody,
      })),
    );
  });

  it("includes the 9 major and 9 minor harmony levels, in order", () => {
    const harmony = LEVELS.filter((level) => level.exercise === "harmony");
    const major = harmony.filter((level) => level.skillId === "harmony-major");
    const minor = harmony.filter((level) => level.skillId === "harmony-minor");

    expect(
      major.map(
        ({ id, skillId, exercise, keyPool, sessionLength, progression }) => ({
          id,
          skillId,
          exercise,
          keyPool,
          sessionLength,
          progression,
        }),
      ),
    ).toEqual(
      EXPECTED_HARMONY_RECIPES.map((progression, index) => ({
        id: `harmony-major-${index + 1}`,
        skillId: "harmony-major",
        exercise: "harmony",
        keyPool: "major",
        sessionLength: 10,
        progression,
      })),
    );

    expect(
      minor.map(
        ({ id, skillId, exercise, keyPool, sessionLength, progression }) => ({
          id,
          skillId,
          exercise,
          keyPool,
          sessionLength,
          progression,
        }),
      ),
    ).toEqual(
      EXPECTED_MINOR_HARMONY_RECIPES.map((progression, index) => ({
        id: `harmony-minor-${index + 1}`,
        skillId: "harmony-minor",
        exercise: "harmony",
        keyPool: "minor",
        sessionLength: 10,
        progression,
      })),
    );
  });

  it("includes three levels for each of the four modal skills, matching the brief", () => {
    const melodyLevels = LEVELS.filter((level) => level.exercise === "melody");
    for (const mode of [
      "dorian",
      "mixolydian",
      "lydian",
      "phrygian",
    ] as const) {
      const skillId = `melody-${mode}` as const;
      const modal = melodyLevels.filter((level) => level.skillId === skillId);
      expect(
        modal.map(
          ({
            id,
            skillId: sid,
            exercise,
            mode: m,
            keyPool,
            sessionLength,
            melody,
          }) => ({
            id,
            skillId: sid,
            exercise,
            mode: m,
            keyPool,
            sessionLength,
            melody,
          }),
        ),
      ).toEqual(
        EXPECTED_MODAL_RECIPES.map((melody, index) => ({
          id: `${skillId}-${index + 1}`,
          skillId,
          exercise: "melody",
          mode,
          keyPool: mode,
          sessionLength: 10,
          melody,
        })),
      );
    }
  });

  it("have a session length of 10", () => {
    expect(SESSION_LENGTH).toBe(10);
  });

  it("have globally unique ids and non-empty names unique within each skill", () => {
    const ids = LEVELS.map((level) => level.id);
    expect(new Set(ids).size).toBe(LEVELS.length);
    for (const skill of SKILLS) {
      const names = skill.levels.map((level) => level.name);
      expect(new Set(names).size).toBe(skill.levels.length);
      for (const name of names) expect(name.trim()).not.toBe("");
    }
  });

  it("can all be satisfied in every key of their named key pool", () => {
    for (const level of LEVELS) {
      const pool = KEY_POOLS[level.keyPool];
      for (const key of pool) {
        if (level.exercise === "melody") {
          expect(key.mode).toBe(level.mode);
          expect(
            () => checkMelodySettings(melodySettings(key, level.melody)),
            `${level.id} in ${formatKey(key)}`,
          ).not.toThrow();
        } else {
          expect(
            () =>
              checkProgressionSettings(
                progressionSettings(key, level.progression),
              ),
            `${level.id} in ${formatKey(key)}`,
          ).not.toThrow();
        }
      }
    }
  });
});

describe("SKILLS", () => {
  it("lists each skill with unique ids, non-empty names, and its levels in order", () => {
    expect(SKILLS.map((skill) => skill.id)).toEqual([
      "melody-major",
      "melody-minor",
      "harmony-major",
      "harmony-minor",
      "melody-dorian",
      "melody-mixolydian",
      "melody-lydian",
      "melody-phrygian",
    ]);
    expect(SKILLS.map((skill) => skill.name)).toEqual([
      "Melody: major",
      "Melody: minor",
      "Chords and progressions",
      "Chords: minor",
      "Melody: dorian",
      "Melody: mixolydian",
      "Melody: lydian",
      "Melody: phrygian",
    ]);
    expect(SKILLS.map((skill) => skill.shortName)).toEqual([
      "Major melody",
      "Minor melody",
      "Chords",
      "Minor chords",
      "Dorian melody",
      "Mixolydian melody",
      "Lydian melody",
      "Phrygian melody",
    ]);
    expect(new Set(SKILLS.map((skill) => skill.id)).size).toBe(SKILLS.length);
    for (const skill of SKILLS) {
      expect(skill.name.trim()).not.toBe("");
      expect(skill.shortName.trim()).not.toBe("");
      expect(skill.levels.length).toBeGreaterThan(0);
    }
  });

  it("places every level in LEVELS into exactly one matching skill", () => {
    const counts = new Map<string, number>();
    for (const skill of SKILLS) {
      for (const level of skill.levels) {
        expect(level.skillId).toBe(skill.id);
        counts.set(level.id, (counts.get(level.id) ?? 0) + 1);
      }
    }
    expect(counts.size).toBe(LEVELS.length);
    for (const level of LEVELS) {
      expect(counts.get(level.id), level.id).toBe(1);
    }
    expect(SKILLS.flatMap((skill) => skill.levels)).toEqual(LEVELS);
  });
});

describe("levelById", () => {
  it("finds each level by its id", () => {
    for (const level of LEVELS) expect(levelById(level.id)).toBe(level);
  });

  it("throws an UnknownLevelError naming the id it could not find", () => {
    let thrown: unknown;
    try {
      levelById("melody-major-9");
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(UnknownLevelError);
    expect(thrown).toMatchObject({
      name: "UnknownLevelError",
      levelId: "melody-major-9",
      message: 'There is no level with the id "melody-major-9"',
    });
  });
});
