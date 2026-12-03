import type { InstrumentId } from "@/audio";
import {
  DICTATION_BPM,
  degreeAnswers,
  dictationTimeline,
  HARMONY_BPM,
  type HarmonyLevel,
  harmonyAnswers,
  harmonyTimeline,
  type Level,
  type MelodyLevel,
  type Question,
  type QuestionResult,
  questionForLevel,
  questionSeeds,
  type Sound,
} from "@/exercises";
import type { SessionKind } from "@/learning";
import { type Attempt, dictationAttempt, harmonyAttempt } from "@/progress";
import type { Chord, MelodyNote, Timeline } from "@/theory";
import { describeChords, describeDegrees } from "./level-list";

// One exercise definition per kind (melody, harmony): everything that differs
// between exercises lives here, so the controller stays generic and the four
// practice screens never branch on the exercise.

/** Any item a practice session's question can hold. */
export type ExerciseItem = MelodyNote | Chord;

/** Non-deterministic context supplied by the controller when recording an attempt. */
export type AttemptContext = Readonly<{
  id: string;
  sessionId: string;
  sessionKind: SessionKind;
  instrument: InstrumentId;
  answeredAt: Date;
  timeZone: string | null;
}>;

/** Exercise-specific wording rendered by the practice screens. */
export type ExerciseCopy = Readonly<{
  /** Singular noun for one item: "note" or "chord". */
  itemSingular: string;
  /** Capitalised singular for screen-reader slots: "Note" or "Chord". */
  itemLabel: string;
  /** Capitalised plural for the summary tile: "Notes" or "Chords". */
  itemsLabel: string;
  /** Prompt shown once the first hearing finishes. */
  prompt: string;
  /** Noun phrase heard after the cadence: "the melody", "the chord" or "the progression". */
  heardNoun: string;
  /** Label on the button that replays the question. */
  replayLabel: string;
  /** Short noun for desktop shortcut hints: "phrase", "chord" or "progression". */
  shortcutNoun: string;
  /** Paragraph on the start screen explaining what the level asks for. */
  startDescription: string;
}>;

/** How the practice controller and screens run one kind of exercise. */
export type ExerciseDefinition<
  L extends Level,
  Item extends ExerciseItem,
> = Readonly<{
  makeQuestion: (level: L, seed: number) => Question<Item, string>;
  makeQuestions: (
    level: L,
    sessionSeed: number,
  ) => readonly Question<Item, string>[];
  vocabulary: (level: L) => readonly string[];
  bpm: number;
  timeline: (
    sound: Sound,
    question: Question<Item, string>,
    given: readonly string[],
  ) => Timeline;
  attempt: (
    result: QuestionResult<Item, string>,
    context: AttemptContext,
  ) => Attempt;
  copy: (level: L) => ExerciseCopy;
}>;

export const MELODY_EXERCISE: ExerciseDefinition<MelodyLevel, MelodyNote> = {
  makeQuestion: (level, seed) => questionForLevel(level, seed),
  makeQuestions: (level, sessionSeed) =>
    questionSeeds(sessionSeed, level.sessionLength).map((seed) =>
      questionForLevel(level, seed),
    ),
  vocabulary: (level) => degreeAnswers(level.mode),
  bpm: DICTATION_BPM,
  timeline: dictationTimeline,
  attempt: dictationAttempt,
  copy: (level) => {
    const { length, degrees } = level.melody;
    const heard = length === 1 ? "one note" : `a melody of ${length} notes`;
    return {
      itemSingular: "note",
      itemLabel: "Note",
      itemsLabel: "Notes",
      prompt: "Name each note by its scale degree.",
      heardNoun: "the melody",
      replayLabel: "Replay phrase",
      shortcutNoun: "phrase",
      startDescription: `Each question plays a cadence that sets the key, then ${heard}. Name each note by its scale degree: ${describeDegrees(degrees, level.mode)}. ${level.sessionLength} questions.`,
    };
  },
};

export const HARMONY_EXERCISE: ExerciseDefinition<HarmonyLevel, Chord> = {
  makeQuestion: (level, seed) => questionForLevel(level, seed),
  makeQuestions: (level, sessionSeed) =>
    questionSeeds(sessionSeed, level.sessionLength).map((seed) =>
      questionForLevel(level, seed),
    ),
  vocabulary: harmonyAnswers,
  bpm: HARMONY_BPM,
  timeline: harmonyTimeline,
  attempt: harmonyAttempt,
  copy: (level) => {
    const { length } = level.progression;
    const single = length === 1;
    const heard = single ? "one chord" : `a progression of ${length} chords`;
    const chords = describeChords(harmonyAnswers(level));
    return {
      itemSingular: "chord",
      itemLabel: "Chord",
      itemsLabel: "Chords",
      prompt: "Name each chord by its roman numeral.",
      heardNoun: single ? "the chord" : "the progression",
      replayLabel: single ? "Replay chord" : "Replay progression",
      shortcutNoun: single ? "chord" : "progression",
      startDescription: `Each question plays a cadence that sets the key, then ${heard}. Name each chord by its roman numeral: ${chords}. ${level.sessionLength} questions.`,
    };
  },
};

/** Screen wording for any level, chosen from its exercise definition. */
export function exerciseCopy(level: Level): ExerciseCopy {
  switch (level.exercise) {
    case "melody":
      return MELODY_EXERCISE.copy(level);
    case "harmony":
      return HARMONY_EXERCISE.copy(level);
  }
}
