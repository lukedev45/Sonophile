import { describe, expect, it } from "vitest";
import { checkMelodySettings, formatKey, melodySettings } from "@/theory";
import { MAJOR_KEY_POOL } from "./key-pool";
import { LEVELS, levelById, SESSION_LENGTH, UnknownLevelError } from "./levels";

const ALL = [1, 2, 3, 4, 5, 6, 7];

describe("LEVELS", () => {
  it("are the brief's difficulty ladder, in order", () => {
    // The table in the Phase 2 brief. Single notes have no moves, so their
    // largest move is 1, which has no effect (see question.test.ts). Repeats
    // are left out, which means off.
    expect(
      LEVELS.map(({ id, sessionLength, melody }) => ({
        id,
        sessionLength,
        melody,
      })),
    ).toEqual([
      {
        id: "melody-major-1",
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

  it("have unique ids and unique, non-empty names", () => {
    const ids = LEVELS.map((level) => level.id);
    const names = LEVELS.map((level) => level.name);
    expect(new Set(ids).size).toBe(LEVELS.length);
    expect(new Set(names).size).toBe(LEVELS.length);
    for (const name of names) expect(name.trim()).not.toBe("");
  });

  it("can all be satisfied in every key of the pool", () => {
    for (const level of LEVELS) {
      for (const key of MAJOR_KEY_POOL) {
        expect(
          () => checkMelodySettings(melodySettings(key, level.melody)),
          `${level.id} in ${formatKey(key)}`,
        ).not.toThrow();
      }
    }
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
