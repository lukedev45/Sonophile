import { describe, expect, it } from "vitest";
import { checkMelodySettings, formatKey, melodySettings } from "@/theory";
import { KEY_POOLS } from "./key-pool";
import {
  LEVELS,
  levelById,
  SESSION_LENGTH,
  SKILLS,
  UnknownLevelError,
} from "./levels";

const ALL = [1, 2, 3, 4, 5, 6, 7];

describe("LEVELS", () => {
  it("keeps the 8 major melody levels with their exercise, skill, key pool and recipes", () => {
    // The table in the Phase 2 brief. Single notes have no moves, so their
    // largest move is 1, which has no effect (see question.test.ts). Repeats
    // are left out, which means off.
    expect(
      LEVELS.map(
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
    ).toEqual([
      {
        id: "melody-major-1",
        skillId: "melody-major",
        exercise: "melody",
        mode: "major",
        keyPool: "major",
        sessionLength: 10,
        melody: {
          length: 1,
          degrees: [1, 3, 5],
          range: { low: 0, high: 7 },
          maxMove: 1,
        },
      },
      {
        id: "melody-major-2",
        skillId: "melody-major",
        exercise: "melody",
        mode: "major",
        keyPool: "major",
        sessionLength: 10,
        melody: {
          length: 1,
          degrees: [1, 2, 3, 4, 5],
          range: { low: 0, high: 7 },
          maxMove: 1,
        },
      },
      {
        id: "melody-major-3",
        skillId: "melody-major",
        exercise: "melody",
        mode: "major",
        keyPool: "major",
        sessionLength: 10,
        melody: {
          length: 1,
          degrees: ALL,
          range: { low: 0, high: 7 },
          maxMove: 1,
        },
      },
      {
        id: "melody-major-4",
        skillId: "melody-major",
        exercise: "melody",
        mode: "major",
        keyPool: "major",
        sessionLength: 10,
        melody: {
          length: 2,
          degrees: ALL,
          range: { low: 0, high: 7 },
          maxMove: 1,
          startDegrees: [1, 3, 5],
        },
      },
      {
        id: "melody-major-5",
        skillId: "melody-major",
        exercise: "melody",
        mode: "major",
        keyPool: "major",
        sessionLength: 10,
        melody: {
          length: 3,
          degrees: ALL,
          range: { low: 0, high: 7 },
          maxMove: 1,
          startDegrees: [1, 3, 5],
        },
      },
      {
        id: "melody-major-6",
        skillId: "melody-major",
        exercise: "melody",
        mode: "major",
        keyPool: "major",
        sessionLength: 10,
        melody: {
          length: 4,
          degrees: ALL,
          range: { low: 0, high: 7 },
          maxMove: 1,
          endDegrees: [1],
        },
      },
      {
        id: "melody-major-7",
        skillId: "melody-major",
        exercise: "melody",
        mode: "major",
        keyPool: "major",
        sessionLength: 10,
        melody: {
          length: 5,
          degrees: ALL,
          range: { low: 0, high: 7 },
          maxMove: 2,
        },
      },
      {
        id: "melody-major-8",
        skillId: "melody-major",
        exercise: "melody",
        mode: "major",
        keyPool: "major",
        sessionLength: 10,
        melody: {
          length: 5,
          degrees: ALL,
          range: { low: -3, high: 7 },
          maxMove: 4,
        },
      },
    ]);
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
        expect(key.mode).toBe(level.mode);
        expect(
          () => checkMelodySettings(melodySettings(key, level.melody)),
          `${level.id} in ${formatKey(key)}`,
        ).not.toThrow();
      }
    }
  });
});

describe("SKILLS", () => {
  it("lists each skill with unique ids, non-empty names, and its levels in order", () => {
    expect(SKILLS.map((skill) => skill.id)).toEqual(["melody-major"]);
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
