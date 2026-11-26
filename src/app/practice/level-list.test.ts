import { describe, expect, it } from "vitest";
import { LEVELS } from "@/exercises";
import { levelEntry, levelTitle, noteCount } from "./level-list";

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
