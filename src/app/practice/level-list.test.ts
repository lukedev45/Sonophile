import { describe, expect, it } from "vitest";
import { LEVELS, type MelodyLevel, SKILLS } from "@/exercises";
import {
  describeChords,
  describeDegrees,
  itemCount,
  levelEntry,
  levelTitle,
} from "./level-list";

describe("levelEntry", () => {
  it("numbers levels from 1 within each skill and links each to the next in that skill", () => {
    expect(levelEntry("melody-major-1")).toMatchObject({
      number: 1,
      previousId: undefined,
      nextId: "melody-major-2",
      skill: { id: "melody-major", name: "Melody: major" },
    });
    expect(levelEntry("melody-major-7")).toMatchObject({
      number: 7,
      previousId: "melody-major-6",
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
    expect(levelEntry("harmony-major-1")).toMatchObject({
      number: 1,
      nextId: "harmony-major-2",
      skill: { id: "harmony-major", name: "Chords and progressions" },
    });
    expect(levelEntry("harmony-major-8")).toMatchObject({
      number: 8,
      nextId: "harmony-major-9",
    });
    expect(levelEntry("harmony-minor-1")).toMatchObject({
      number: 1,
      nextId: "harmony-minor-2",
      skill: { id: "harmony-minor", name: "Chords: minor" },
    });
    expect(levelEntry("harmony-minor-8")).toMatchObject({
      number: 8,
      nextId: "harmony-minor-9",
    });
    expect(levelEntry("melody-dorian-1")).toMatchObject({
      number: 1,
      nextId: "melody-dorian-2",
      skill: { id: "melody-dorian", name: "Melody: dorian" },
    });
    expect(levelEntry("melody-phrygian-2")).toMatchObject({
      number: 2,
      nextId: "melody-phrygian-3",
      skill: { id: "melody-phrygian", name: "Melody: phrygian" },
    });
  });

  it("gives the last level of each skill no next level", () => {
    for (const skill of SKILLS) {
      const last = skill.levels.at(-1);
      expect(levelEntry(last?.id ?? "")).toMatchObject({
        number: skill.levels.length,
        nextId: undefined,
      });
    }
  });

  it("finds no entry for an unknown level id", () => {
    expect(levelEntry("melody-major-9")).toBeUndefined();
    expect(levelEntry("melody-minor-9")).toBeUndefined();
    expect(levelEntry("harmony-major-10")).toBeUndefined();
    expect(levelEntry("harmony-minor-10")).toBeUndefined();
    expect(levelEntry("")).toBeUndefined();
  });
});

describe("itemCount", () => {
  it("says how many notes or chords each question has", () => {
    const melody = [
      "1 note",
      "1 note",
      "1 note",
      "2 notes",
      "3 notes",
      "4 notes",
      "5 notes",
      "5 notes",
    ];
    const harmony = [
      "1 chord",
      "1 chord",
      "1 chord",
      "1 chord",
      "3 chords",
      "4 chords",
      "4 chords",
      "4 chords",
      "4 chords",
    ];
    const modal = ["1 note", "4 notes", "5 notes"];
    expect(LEVELS.map(itemCount)).toEqual([
      ...melody,
      ...melody,
      ...harmony,
      ...harmony,
      ...modal,
      ...modal,
      ...modal,
      ...modal,
    ]);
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
    const harmony1 = levelEntry("harmony-major-1");
    expect(harmony1 && levelTitle(harmony1)).toBe(
      "Chords 1: Primary chords: I, IV, V",
    );
    const harmony3 = levelEntry("harmony-major-3");
    expect(harmony3 && levelTitle(harmony3)).toBe("Chords 3: Adding ii");
    const minorHarmony1 = levelEntry("harmony-minor-1");
    expect(minorHarmony1 && levelTitle(minorHarmony1)).toBe(
      "Minor chords 1: Primary chords: i, iv, V",
    );
    const minorHarmony2 = levelEntry("harmony-minor-2");
    expect(minorHarmony2 && levelTitle(minorHarmony2)).toBe(
      "Minor chords 2: Adding ♭VI",
    );
    const dorian2 = levelEntry("melody-dorian-2");
    expect(dorian2 && levelTitle(dorian2)).toBe(
      "Dorian melody 2: Four notes home",
    );
    const lydian1 = levelEntry("melody-lydian-1");
    expect(lydian1 && levelTitle(lydian1)).toBe("Lydian melody 1: All seven");
  });
});

describe("describeDegrees", () => {
  it("summarises each major level's degrees in plain English", () => {
    const majorLevels = LEVELS.filter(
      (level): level is MelodyLevel =>
        level.exercise === "melody" && level.skillId === "melody-major",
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
    const minorLevels = LEVELS.filter(
      (level): level is MelodyLevel =>
        level.exercise === "melody" && level.skillId === "melody-minor",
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

  it("formats modal degree lists with altered degrees", () => {
    const all = [1, 2, 3, 4, 5, 6, 7] as const;
    expect(describeDegrees(all, "dorian")).toBe("1, 2, ♭3, 4, 5, 6 or ♭7");
    expect(describeDegrees(all, "mixolydian")).toBe("1, 2, 3, 4, 5, 6 or ♭7");
    expect(describeDegrees(all, "lydian")).toBe("1, 2, 3, #4, 5, 6 or 7");
    expect(describeDegrees(all, "phrygian")).toBe("1, ♭2, ♭3, 4, 5, ♭6 or ♭7");
  });

  it("handles single, pair, unsorted and duplicate degree lists", () => {
    expect(describeDegrees([1])).toBe("1");
    expect(describeDegrees([5, 1])).toBe("1 or 5");
    expect(describeDegrees([5, 1, 3, 1])).toBe("1, 3 or 5");
    expect(describeDegrees([2, 3, 4])).toBe("2 to 4");
  });
});

describe("describeChords", () => {
  it("summarises each harmony level's chords in scale order", () => {
    const harmonyLevels = LEVELS.filter(
      (level) => level.exercise === "harmony",
    );
    expect(
      harmonyLevels.map((level) => describeChords(level.progression.chords)),
    ).toEqual([
      "I, IV or V",
      "I, IV, V or vi",
      "I, ii, IV, V or vi",
      "I, ii, iii, IV, V or vi",
      "I, IV or V",
      "I, IV or V",
      "I, IV, V or vi",
      "I, ii, IV, V or vi",
      "I, ii, iii, IV, V or vi",
      "i, iv or V",
      "i, iv, V or ♭VI",
      "i, iv, V, ♭VI or ♭VII",
      "i, ♭III, iv, V, ♭VI or ♭VII",
      "i, iv or V",
      "i, iv or V",
      "i, iv, V or ♭VI",
      "i, iv, V, ♭VI or ♭VII",
      "i, ♭III, iv, V, ♭VI or ♭VII",
    ]);
  });

  it("formats flat numerals and handles empty, single, pair and duplicate lists", () => {
    expect(describeChords([])).toBe("");
    expect(describeChords(["I"])).toBe("I");
    expect(describeChords(["I", "bVII"])).toBe("I or ♭VII");
    expect(describeChords(["i", "bII", "bVII"])).toBe("i, ♭II or ♭VII");
    expect(describeChords(["V", "I", "V"])).toBe("V or I");
  });
});
