import { describe, expect, it } from "vitest";
import { LEVELS } from "@/exercises";
import {
  describeDegrees,
  levelEntry,
  levelTitle,
  noteCount,
} from "./level-list";

describe("levelEntry", () => {
  it("numbers levels from 1 and links each to the next", () => {
    expect(levelEntry("melody-major-1")).toMatchObject({
      number: 1,
      nextId: "melody-major-2",
    });
    expect(levelEntry("melody-major-7")).toMatchObject({
      number: 7,
      nextId: "melody-major-8",
    });
  });

  it("gives the last level no next level", () => {
    const last = LEVELS.at(-1);
    expect(levelEntry(last?.id ?? "")).toMatchObject({
      number: LEVELS.length,
      nextId: undefined,
    });
  });

  it("finds no entry for an unknown id", () => {
    expect(levelEntry("melody-major-9")).toBeUndefined();
    expect(levelEntry("")).toBeUndefined();
  });
});

describe("noteCount", () => {
  it("says how many notes each question has", () => {
    expect(LEVELS.map(noteCount)).toEqual([
      "1 note",
      "1 note",
      "1 note",
      "2 notes",
      "3 notes",
      "4 notes",
      "5 notes",
      "5 notes",
    ]);
  });
});

describe("levelTitle", () => {
  it("names a level by its number and name", () => {
    const entry = levelEntry("melody-major-3");
    expect(entry && levelTitle(entry)).toBe("Level 3: All seven");
  });
});

describe("describeDegrees", () => {
  it("summarises each level's degrees in plain English", () => {
    expect(
      LEVELS.map((level) => describeDegrees(level.melody.degrees)),
    ).toEqual([
      "1, 3 or 5",
      "1 to 5",
      "1 to 7",
      "1 to 7",
      "1 to 7",
      "1 to 7",
      "1 to 7",
      "1 to 7",
    ]);
  });

  it("handles single, pair, unsorted and duplicate degree lists", () => {
    expect(describeDegrees([1])).toBe("1");
    expect(describeDegrees([5, 1])).toBe("1 or 5");
    expect(describeDegrees([5, 1, 3, 1])).toBe("1, 3 or 5");
    expect(describeDegrees([2, 3, 4])).toBe("2 to 4");
  });
});
