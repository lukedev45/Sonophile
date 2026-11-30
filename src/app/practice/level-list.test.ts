import { describe, expect, it } from "vitest";
import {
  describeDegrees,
  levelEntry,
  levelTitle,
  noteCount,
  PLAYABLE_LEVELS,
  PLAYABLE_SKILLS,
} from "./level-list";

describe("levelEntry", () => {
  it("numbers levels from 1 within each skill and links each to the next in that skill", () => {
    expect(levelEntry("melody-major-1")).toMatchObject({
      number: 1,
      nextId: "melody-major-2",
      skill: { id: "melody-major", name: "Melody: major" },
    });
    expect(levelEntry("melody-major-7")).toMatchObject({
      number: 7,
      nextId: "melody-major-8",
    });
    expect(levelEntry("melody-minor-1")).toMatchObject({
      number: 1,
      nextId: "melody-minor-2",
      skill: { id: "melody-minor", name: "Melody: minor" },
    });
    expect(levelEntry("melody-minor-7")).toMatchObject({
      number: 7,
      nextId: "melody-minor-8",
    });
  });

  it("gives the last level of each skill no next level", () => {
    for (const skill of PLAYABLE_SKILLS) {
      const last = skill.levels.at(-1);
      expect(levelEntry(last?.id ?? "")).toMatchObject({
        number: skill.levels.length,
        nextId: undefined,
      });
    }
  });

  it("finds no entry for an unknown or not-yet-playable level id", () => {
    expect(levelEntry("melody-major-9")).toBeUndefined();
    expect(levelEntry("melody-minor-9")).toBeUndefined();
    expect(levelEntry("harmony-major-1")).toBeUndefined();
    expect(levelEntry("")).toBeUndefined();
  });
});

describe("noteCount", () => {
  it("says how many notes each question has", () => {
    const expected = [
      "1 note",
      "1 note",
      "1 note",
      "2 notes",
      "3 notes",
      "4 notes",
      "5 notes",
      "5 notes",
    ];
    expect(PLAYABLE_LEVELS.map(noteCount)).toEqual([...expected, ...expected]);
  });
});

describe("levelTitle", () => {
  it("names a level by its skill short name, number and name", () => {
    const major = levelEntry("melody-major-3");
    expect(major && levelTitle(major)).toBe("Major melody 3: All seven");
    const minor = levelEntry("melody-minor-1");
    expect(minor && levelTitle(minor)).toBe(
      "Minor melody 1: Home notes: 1, ♭3, 5",
    );
  });
});

describe("describeDegrees", () => {
  it("summarises each major level's degrees in plain English", () => {
    const majorLevels = PLAYABLE_LEVELS.filter(
      (level) => level.skillId === "melody-major",
    );
    expect(
      majorLevels.map((level) =>
        describeDegrees(level.melody.degrees, level.mode),
      ),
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

  it("shows flat signs for altered minor degrees", () => {
    const minorLevels = PLAYABLE_LEVELS.filter(
      (level) => level.skillId === "melody-minor",
    );
    expect(
      minorLevels.map((level) =>
        describeDegrees(level.melody.degrees, level.mode),
      ),
    ).toEqual([
      "1, ♭3 or 5",
      "1, 2, ♭3, 4 or 5",
      "1, 2, ♭3, 4, 5, ♭6 or ♭7",
      "1, 2, ♭3, 4, 5, ♭6 or ♭7",
      "1, 2, ♭3, 4, 5, ♭6 or ♭7",
      "1, 2, ♭3, 4, 5, ♭6 or ♭7",
      "1, 2, ♭3, 4, 5, ♭6 or ♭7",
      "1, 2, ♭3, 4, 5, ♭6 or ♭7",
    ]);
  });

  it("handles single, pair, unsorted and duplicate degree lists", () => {
    expect(describeDegrees([1])).toBe("1");
    expect(describeDegrees([5, 1])).toBe("1 or 5");
    expect(describeDegrees([5, 1, 3, 1])).toBe("1, 3 or 5");
    expect(describeDegrees([2, 3, 4])).toBe("2 to 4");
  });
});
