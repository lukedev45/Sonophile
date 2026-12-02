import { formatKey, MAX_SEED } from "@/theory";
import { degreeAnswers } from "./dictation";
import { harmonyAnswers } from "./harmony";
import { type ExerciseKind, type Level, LEVELS } from "./levels";
import { type Mark, markAnswers } from "./marking";
import {
  type ExerciseQuestion,
  QUESTION_GENERATOR_VERSION,
  questionForLevel,
} from "./question";

/**
 * The inputs needed to regenerate a question and re-mark the given answers.
 * Client-claimed `correct` and `fullyCorrect` fields are deliberately absent so
 * callers cannot pass them in by mistake.
 */
export type RecheckInput = Readonly<{
  levelId: string;
  seed: number;
  generatorVersion: number;
  key: string;
  given: readonly string[];
  exercise?: ExerciseKind;
}>;

/** Why a submitted answer set could not be re-checked against a generated question. */
export type RecheckRejectionReason =
  | "unsupported_generator_version"
  | "seed_out_of_range"
  | "unknown_level"
  | "exercise_mismatch"
  | "key_mismatch"
  | "wrong_answer_count"
  | "invalid_answer";

export type RecheckAccepted = Readonly<{
  ok: true;
  question: ExerciseQuestion;
  marks: readonly Mark<string>[];
  fullyCorrect: boolean;
}>;

export type RecheckRejected = Readonly<{
  ok: false;
  reason: RecheckRejectionReason;
  message: string;
}>;

export type RecheckResult = RecheckAccepted | RecheckRejected;

function answerVocabulary(level: Level): readonly string[] {
  switch (level.exercise) {
    case "melody":
      return degreeAnswers(level.mode);
    case "harmony":
      return harmonyAnswers(level);
  }
}

/**
 * Regenerates the question from `(levelId, seed)` and re-marks `given` against
 * the regenerated expected answers. Pure and deterministic, so the server and
 * browser run the exact same logic without touching storage, audio or the clock.
 */
export function recheckAnswers(input: RecheckInput): RecheckResult {
  if (input.generatorVersion !== QUESTION_GENERATOR_VERSION) {
    return {
      ok: false,
      reason: "unsupported_generator_version",
      message: `Unsupported generator version ${String(input.generatorVersion)}; expected ${String(QUESTION_GENERATOR_VERSION)}`,
    };
  }

  if (
    !Number.isInteger(input.seed) ||
    input.seed < 0 ||
    input.seed > MAX_SEED
  ) {
    return {
      ok: false,
      reason: "seed_out_of_range",
      message: `Seed ${String(input.seed)} must be an integer between 0 and ${String(MAX_SEED)}`,
    };
  }

  const level = LEVELS.find((candidate) => candidate.id === input.levelId);
  if (level === undefined) {
    return {
      ok: false,
      reason: "unknown_level",
      message: `Unknown level ${JSON.stringify(input.levelId)}`,
    };
  }

  if (input.exercise !== undefined && input.exercise !== level.exercise) {
    return {
      ok: false,
      reason: "exercise_mismatch",
      message: `Level ${level.id} is a ${level.exercise} level, not ${input.exercise}`,
    };
  }

  const question = questionForLevel(level, input.seed);
  const expectedKey = formatKey(question.key);
  if (input.key !== expectedKey) {
    return {
      ok: false,
      reason: "key_mismatch",
      message: `Key ${JSON.stringify(input.key)} does not match regenerated key ${JSON.stringify(expectedKey)}`,
    };
  }

  if (input.given.length !== question.answers.length) {
    return {
      ok: false,
      reason: "wrong_answer_count",
      message: `Expected ${String(question.answers.length)} answers, received ${String(input.given.length)}`,
    };
  }

  const allowed = new Set(answerVocabulary(level));
  const invalidAnswer = input.given.find((answer) => !allowed.has(answer));
  if (invalidAnswer !== undefined) {
    return {
      ok: false,
      reason: "invalid_answer",
      message: `Answer ${JSON.stringify(invalidAnswer)} is not in the vocabulary for ${level.id}`,
    };
  }

  const marks = markAnswers(question.answers, input.given);
  const fullyCorrect = marks.every((mark) => mark.correct);

  return {
    ok: true,
    question,
    marks,
    fullyCorrect,
  };
}
