import { describe, expect, it } from "vitest";
import {
  DICTATION_BPM,
  dictationTimeline,
  HARMONY_BPM,
  type HarmonyLevel,
  harmonyAnswers,
  harmonyTimeline,
  LEVELS,
  levelById,
  markAnswers,
  type MelodyLevel,
  questionForLevel,
  questionSeeds,
} from "@/exercises";
import { dictationAttempt, harmonyAttempt } from "@/progress";
import {
  exerciseCopy,
  HARMONY_EXERCISE,
  MELODY_EXERCISE,
} from "./exercise-definition";

const SEED = 2026;
const CONTEXT = {
  id: "00000000-0000-4000-8000-000000000001",
  sessionId: "11111111-1111-4111-8111-000000000001",
  sessionKind: "level" as const,
  instrument: "piano" as const,
  answeredAt: new Date(Date.UTC(2026, 10, 30, 12, 0, 0)),
  timeZone: "Europe/London",
};

function melodyLevel(id: string): MelodyLevel {
  const level = levelById(id);
  if (level.exercise !== "melody") {
    throw new Error(`Expected ${id} to be a melody level`);
  }
  return level;
}

function harmonyLevel(id: string): HarmonyLevel {
  const level = levelById(id);
  if (level.exercise !== "harmony") {
    throw new Error(`Expected ${id} to be a harmony level`);
  }
  return level;
}

describe("MELODY_EXERCISE", () => {
  it("makes questions, vocabulary, bpm, timelines and attempts for melody levels", () => {
    const level = melodyLevel("melody-minor-5");
    const questions = MELODY_EXERCISE.makeQuestions(level, SEED);
    expect(questions).toEqual(
      questionSeeds(SEED, level.sessionLength).map((seed) =>
        questionForLevel(level, seed),
      ),
    );
    expect(MELODY_EXERCISE.vocabulary(level)).toEqual([
      "1",
      "2",
      "b3",
      "4",
      "5",
      "b6",
      "b7",
    ]);
    expect(MELODY_EXERCISE.bpm).toBe(DICTATION_BPM);

    const first = questions[0];
    if (first === undefined) throw new Error("expected a question");
    expect(
      MELODY_EXERCISE.timeline("cadence-then-question", first, []),
    ).toEqual(dictationTimeline("cadence-then-question", first, []));
    expect(MELODY_EXERCISE.timeline("given", first, first.answers)).toEqual(
      dictationTimeline("given", first, first.answers),
    );

    const result = {
      index: 0,
      question: first,
      marks: markAnswers(first.answers, first.answers),
      fullyCorrect: true,
      responseTimeMs: 1200,
      cadenceReplays: 0,
      questionReplays: 1,
    };
    expect(MELODY_EXERCISE.attempt(result, CONTEXT)).toEqual(
      dictationAttempt(result, CONTEXT),
    );
  });

  it("produces melody screen copy for single-note and multi-note levels", () => {
    expect(MELODY_EXERCISE.copy(melodyLevel("melody-major-1"))).toEqual({
      itemSingular: "note",
      itemLabel: "Note",
      itemsLabel: "Notes",
      prompt: "Name each note by its scale degree.",
      heardNoun: "the melody",
      replayLabel: "Replay phrase",
      shortcutNoun: "phrase",
      startDescription:
        "Each question plays a cadence that sets the key, then one note. Name each note by its scale degree: 1, 3 or 5. 10 questions.",
    });
    expect(
      MELODY_EXERCISE.copy(melodyLevel("melody-minor-5")).startDescription,
    ).toBe(
      "Each question plays a cadence that sets the key, then a melody of 3 notes. Name each note by its scale degree: 1, 2, ♭3, 4, 5, ♭6 or ♭7. 10 questions.",
    );
  });
});

describe("HARMONY_EXERCISE", () => {
  it("makes questions, scale-order vocabulary, bpm, timelines and attempts for harmony levels", () => {
    const level = harmonyLevel("harmony-major-5");
    const questions = HARMONY_EXERCISE.makeQuestions(level, SEED);
    expect(questions).toEqual(
      questionSeeds(SEED, level.sessionLength).map((seed) =>
        questionForLevel(level, seed),
      ),
    );
    expect(HARMONY_EXERCISE.vocabulary(level)).toEqual(harmonyAnswers(level));
    expect(
      HARMONY_EXERCISE.vocabulary(harmonyLevel("harmony-major-9")),
    ).toEqual(["I", "ii", "iii", "IV", "V", "vi"]);
    expect(HARMONY_EXERCISE.bpm).toBe(HARMONY_BPM);

    const first = questions[0];
    if (first === undefined) throw new Error("expected a question");
    expect(
      HARMONY_EXERCISE.timeline("cadence-then-question", first, []),
    ).toEqual(harmonyTimeline("cadence-then-question", first, []));
    expect(HARMONY_EXERCISE.timeline("given", first, first.answers)).toEqual(
      harmonyTimeline("given", first, first.answers),
    );

    const result = {
      index: 0,
      question: first,
      marks: markAnswers(first.answers, first.answers),
      fullyCorrect: true,
      responseTimeMs: 2500,
      cadenceReplays: 1,
      questionReplays: 2,
    };
    expect(HARMONY_EXERCISE.attempt(result, CONTEXT)).toEqual(
      harmonyAttempt(result, CONTEXT),
    );
  });

  it("produces harmony screen copy for single-chord and progression levels", () => {
    expect(HARMONY_EXERCISE.copy(harmonyLevel("harmony-major-1"))).toEqual({
      itemSingular: "chord",
      itemLabel: "Chord",
      itemsLabel: "Chords",
      prompt: "Name each chord by its roman numeral.",
      heardNoun: "the chord",
      replayLabel: "Replay chord",
      shortcutNoun: "chord",
      startDescription:
        "Each question plays a cadence that sets the key, then one chord. Name each chord by its roman numeral: I, IV or V. 10 questions.",
    });
    expect(HARMONY_EXERCISE.copy(harmonyLevel("harmony-major-5"))).toEqual({
      itemSingular: "chord",
      itemLabel: "Chord",
      itemsLabel: "Chords",
      prompt: "Name each chord by its roman numeral.",
      heardNoun: "the progression",
      replayLabel: "Replay progression",
      shortcutNoun: "progression",
      startDescription:
        "Each question plays a cadence that sets the key, then a progression of 3 chords. Name each chord by its roman numeral: I, IV or V. 10 questions.",
    });
    expect(
      HARMONY_EXERCISE.copy(harmonyLevel("harmony-major-9")).startDescription,
    ).toBe(
      "Each question plays a cadence that sets the key, then a progression of 4 chords. Name each chord by its roman numeral: I, ii, iii, IV, V or vi. 10 questions.",
    );
  });
});

describe("exerciseCopy", () => {
  it("dispatches by level exercise for every level in LEVELS", () => {
    for (const level of LEVELS) {
      const expected =
        level.exercise === "melody"
          ? MELODY_EXERCISE.copy(level)
          : HARMONY_EXERCISE.copy(level);
      expect(exerciseCopy(level)).toEqual(expected);
    }
  });
});
