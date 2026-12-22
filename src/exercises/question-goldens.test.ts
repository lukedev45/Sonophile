import { describe, expect, it } from "vitest";
import {
  formatKey,
  formatPitch,
  formatRomanNumeral,
  formatScaleDegree,
  MAX_SEED,
  MELODY_GENERATOR_VERSION,
  PROGRESSION_GENERATOR_VERSION,
} from "@/theory";
import {
  type ExerciseQuestion,
  LEVELS,
  makeQuestion,
  QUESTION_GENERATOR_VERSION,
} from "./index";

/** A question as text: its key, then each item (degree:pitch or numeral). */
function describeQuestion(question: ExerciseQuestion): string {
  const items =
    question.exercise === "melody"
      ? question.items.map(
          (note) =>
            `${formatScaleDegree(note.degree)}:${formatPitch(note.pitch)}`,
        )
      : question.items.map(formatRomanNumeral);
  return `${formatKey(question.key)}: ${items.join(" ")}`;
}

// The exact output of question generator version 1, through the public API.
// A stored attempt is only its level id, seed and version, so these phrases
// are what the server will regenerate in Phase 4.
//
// Never edit an expected question to make a test pass. If the output changes
// on purpose (a level's settings, the key pool, the order of draws, or a
// theory generator), bump QUESTION_GENERATOR_VERSION, regenerate these and
// say so in the pull request.
const QUESTION_GOLDENS = [
  { levelId: "melody-major-1", seed: 0, expected: "G major: 3:B3" },
  { levelId: "melody-major-1", seed: 1, expected: "A major: 5:E4" },
  { levelId: "melody-major-1", seed: MAX_SEED, expected: "Ab major: 5:Eb4" },
  { levelId: "melody-major-2", seed: 1, expected: "A major: 4:D4" },
  { levelId: "melody-major-3", seed: 1, expected: "A major: 5:E4" },
  { levelId: "melody-major-4", seed: 1, expected: "A major: 5:E4 4:D4" },
  { levelId: "melody-major-5", seed: 1, expected: "A major: 5:E4 4:D4 5:E4" },
  {
    levelId: "melody-major-5",
    seed: 123456789,
    expected: "Bb major: 1:Bb3 2:C4 3:D4",
  },
  {
    levelId: "melody-major-6",
    seed: 1,
    expected: "A major: 5:E4 6:F#4 7:G#4 1:A4",
  },
  {
    levelId: "melody-major-7",
    seed: 1,
    expected: "A major: 5:E4 3:C#4 4:D4 5:E4 4:D4",
  },
  {
    levelId: "melody-major-8",
    seed: 0,
    expected: "G major: 6:E3 5:D3 1:G3 7:F#3 6:E3",
  },
  {
    levelId: "melody-major-8",
    seed: 1,
    expected: "A major: 4:D4 2:B3 3:C#4 4:D4 2:B3",
  },
  { levelId: "melody-minor-1", seed: 0, expected: "E minor: b3:G4" },
  { levelId: "melody-minor-1", seed: 1, expected: "F# minor: 5:C#5" },
  { levelId: "melody-minor-1", seed: MAX_SEED, expected: "F minor: 5:C5" },
  { levelId: "melody-minor-2", seed: 1, expected: "F# minor: 4:B4" },
  { levelId: "melody-minor-3", seed: 1, expected: "F# minor: 5:C#5" },
  { levelId: "melody-minor-4", seed: 1, expected: "F# minor: 5:C#5 4:B4" },
  {
    levelId: "melody-minor-5",
    seed: 1,
    expected: "F# minor: 5:C#5 4:B4 5:C#5",
  },
  {
    levelId: "melody-minor-5",
    seed: 123456789,
    expected: "G minor: 1:G3 2:A3 b3:Bb3",
  },
  {
    levelId: "melody-minor-6",
    seed: 1,
    expected: "F# minor: 5:C#5 b6:D5 b7:E5 1:F#5",
  },
  {
    levelId: "melody-minor-7",
    seed: 1,
    expected: "F# minor: 5:C#5 b3:A4 4:B4 5:C#5 4:B4",
  },
  {
    levelId: "melody-minor-8",
    seed: 0,
    expected: "E minor: b6:C4 5:B3 1:E4 b7:D4 b6:C4",
  },
  {
    levelId: "melody-minor-8",
    seed: 1,
    expected: "F# minor: 4:B4 1:F#4 2:G#4 b3:A4 1:F#4",
  },
  { levelId: "harmony-major-1", seed: 0, expected: "G major: I" },
  { levelId: "harmony-major-1", seed: 1, expected: "A major: IV" },
  { levelId: "harmony-major-1", seed: MAX_SEED, expected: "Ab major: IV" },
  { levelId: "harmony-major-2", seed: 1, expected: "A major: V" },
  { levelId: "harmony-major-3", seed: 1, expected: "A major: V" },
  { levelId: "harmony-major-4", seed: 1, expected: "A major: IV" },
  { levelId: "harmony-major-5", seed: 1, expected: "A major: I IV V" },
  { levelId: "harmony-major-6", seed: 1, expected: "A major: I IV V IV" },
  { levelId: "harmony-major-7", seed: 1, expected: "A major: I IV V vi" },
  { levelId: "harmony-major-8", seed: 1, expected: "A major: I ii V vi" },
  { levelId: "harmony-major-9", seed: 0, expected: "G major: I ii vi ii" },
  { levelId: "harmony-major-9", seed: 1, expected: "A major: I ii IV V" },
  { levelId: "harmony-minor-1", seed: 0, expected: "E minor: i" },
  { levelId: "harmony-minor-1", seed: 1, expected: "F# minor: iv" },
  { levelId: "harmony-minor-1", seed: MAX_SEED, expected: "F minor: iv" },
  { levelId: "harmony-minor-2", seed: 1, expected: "F# minor: V" },
  { levelId: "harmony-minor-3", seed: 1, expected: "F# minor: bVI" },
  { levelId: "harmony-minor-4", seed: 1, expected: "F# minor: V" },
  { levelId: "harmony-minor-5", seed: 1, expected: "F# minor: i iv V" },
  { levelId: "harmony-minor-6", seed: 1, expected: "F# minor: i iv V iv" },
  { levelId: "harmony-minor-7", seed: 1, expected: "F# minor: i iv V bVI" },
  { levelId: "harmony-minor-8", seed: 1, expected: "F# minor: i iv bVI bVII" },
  {
    levelId: "harmony-minor-9",
    seed: 0,
    expected: "E minor: i bIII bVII bIII",
  },
  { levelId: "harmony-minor-9", seed: 1, expected: "F# minor: i bIII V bVI" },
  { levelId: "melody-dorian-1", seed: 0, expected: "A dorian: 4:D4" },
  { levelId: "melody-dorian-1", seed: 1, expected: "B dorian: 5:F#4" },
  { levelId: "melody-dorian-1", seed: MAX_SEED, expected: "Bb dorian: 6:G4" },
  {
    levelId: "melody-dorian-2",
    seed: 1,
    expected: "B dorian: 5:F#4 6:G#4 b7:A4 1:B4",
  },
  {
    levelId: "melody-dorian-3",
    seed: 1,
    expected: "B dorian: 5:F#4 b3:D4 4:E4 5:F#4 4:E4",
  },
  { levelId: "melody-mixolydian-1", seed: 1, expected: "E mixolydian: 5:B4" },
  {
    levelId: "melody-mixolydian-2",
    seed: 1,
    expected: "E mixolydian: 5:B4 6:C#5 b7:D5 1:E5",
  },
  {
    levelId: "melody-mixolydian-3",
    seed: 1,
    expected: "E mixolydian: 5:B4 3:G#4 4:A4 5:B4 4:A4",
  },
  { levelId: "melody-lydian-1", seed: 1, expected: "D lydian: 5:A4" },
  {
    levelId: "melody-lydian-2",
    seed: 1,
    expected: "D lydian: 5:A4 6:B4 7:C#5 1:D5",
  },
  {
    levelId: "melody-lydian-3",
    seed: 1,
    expected: "D lydian: 5:A4 3:F#4 #4:G#4 5:A4 #4:G#4",
  },
  { levelId: "melody-phrygian-1", seed: 1, expected: "C# phrygian: 5:G#4" },
  {
    levelId: "melody-phrygian-2",
    seed: 1,
    expected: "C# phrygian: 5:G#4 b6:A4 b7:B4 1:C#5",
  },
  {
    levelId: "melody-phrygian-3",
    seed: 0,
    expected: "B phrygian: b2:C4 1:B3 b3:D4 b2:C4 1:B3",
  },
  {
    levelId: "melody-phrygian-3",
    seed: 1,
    expected: "C# phrygian: 5:G#4 b3:E4 4:F#4 5:G#4 4:F#4",
  },
] as const;

describe("the golden questions of question generator version 1", () => {
  it("are for version 1, built on melody and progression generators version 1", () => {
    // A new generator version changes questions, so it must come with a new
    // question generator version and new goldens.
    expect(QUESTION_GENERATOR_VERSION).toBe(1);
    expect(MELODY_GENERATOR_VERSION).toBe(1);
    expect(PROGRESSION_GENERATOR_VERSION).toBe(1);
  });

  for (const golden of QUESTION_GOLDENS) {
    it(`${golden.levelId}, seed ${golden.seed} is ${golden.expected}`, () => {
      const question = makeQuestion(golden.levelId, golden.seed);
      expect(describeQuestion(question)).toBe(golden.expected);
      expect(question.answers).toEqual(
        question.exercise === "melody"
          ? question.items.map((note) => formatScaleDegree(note.degree))
          : question.items.map(formatRomanNumeral),
      );
    });
  }

  it("cover every level, seed 0 and the largest seed", () => {
    const covered = new Set(QUESTION_GOLDENS.map((golden) => golden.levelId));
    expect(covered).toEqual(new Set(LEVELS.map((level) => level.id)));
    const seeds = QUESTION_GOLDENS.map((golden): number => golden.seed);
    expect(seeds).toContain(0);
    expect(seeds).toContain(MAX_SEED);
  });
});
