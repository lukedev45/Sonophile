import { z } from "zod";
import type { SkillId } from "@/exercises";
import {
  type DailyGoal,
  type LearningAttempt,
  type LearningSummary,
  type ReviewQuestionSpec,
  selectReviewQuestions,
  type SessionOutcome,
  summarizeLearning,
  summarizeSessionOutcome,
} from "@/learning";
import { MAX_SEED } from "@/theory";
import type { GuestStore } from "./guest-store";
import { browserTimeZone, localDateFor } from "./local-date";
import { type Attempt, dailyGoalSchema, sessionKindSchema } from "./schema";

const SKILL_IDS: readonly [SkillId, ...SkillId[]] = [
  "melody-major",
  "melody-minor",
  "harmony-major",
  "harmony-minor",
  "melody-dorian",
  "melody-mixolydian",
  "melody-lydian",
  "melody-phrygian",
];

const localDateStringSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const percentSchema = z.int().min(0).max(100);
const nonNegIntSchema = z.int().min(0);

const accuracyStatsSchema = z.strictObject({
  itemsCorrect: nonNegIntSchema,
  itemsTotal: nonNegIntSchema,
  percent: percentSchema.nullable(),
});

const confusionSchema = z.strictObject({
  asked: z.string().min(1),
  given: z.string().min(1),
  count: z.int().min(1),
});

const levelSummarySchema = z.strictObject({
  levelId: z.string().min(1),
  skillId: z.enum(SKILL_IDS),
  status: z.enum(["locked", "open", "passed"]),
  open: z.boolean(),
  passed: z.boolean(),
  questionsAnswered: nonNegIntSchema,
  questionsAnswered30d: nonNegIntSchema,
  sessionsFinished: nonNegIntSchema,
  bestSessionScore: percentSchema.nullable(),
  accuracy30d: accuracyStatsSchema,
  accuracyAllTime: accuracyStatsSchema,
});

const skillSummarySchema = z.strictObject({
  skillId: z.enum(SKILL_IDS),
  openLevelIds: z.array(z.string().min(1)),
  passedCount: nonNegIntSchema,
  totalLevels: nonNegIntSchema,
  itemsAnsweredAllTime: nonNegIntSchema,
  questionsAnswered30d: nonNegIntSchema,
  questionsAnsweredAllTime: nonNegIntSchema,
  accuracy30d: accuracyStatsSchema,
  accuracyAllTime: accuracyStatsSchema,
  topMixUps: z.array(confusionSchema),
  reviewAvailable: z.boolean(),
});

const dailyGoalProgressSchema = z.strictObject({
  target: dailyGoalSchema,
  sessionsToday: nonNegIntSchema,
  met: z.boolean(),
});

const weeklyAccuracyBucketSchema = z.strictObject({
  startDate: localDateStringSchema,
  endDate: localDateStringSchema,
  itemsCorrect: nonNegIntSchema,
  itemsTotal: nonNegIntSchema,
  percent: percentSchema.nullable(),
});

/** Strict Zod schema for `LearningSummary` returned by `GET /api/me/summary`. */
export const learningSummarySchema: z.ZodType<LearningSummary> = z.strictObject(
  {
    totalAttempts: nonNegIntSchema,
    totalXp: nonNegIntSchema,
    xpToday: nonNegIntSchema,
    currentStreak: nonNegIntSchema,
    longestStreak: nonNegIntSchema,
    dailyGoal: dailyGoalProgressSchema,
    continueLevelId: z.string(),
    levels: z.record(z.string(), levelSummarySchema),
    skills: z.record(z.string(), skillSummarySchema),
    weeklyAccuracy: z.array(weeklyAccuracyBucketSchema),
  },
);

/** Strict Zod schema for `SessionOutcome` returned by `GET /api/me/summary?sessionId=...`. */
export const sessionOutcomeSchema: z.ZodType<SessionOutcome> = z.strictObject({
  sessionId: z.string().min(1),
  sessionKind: sessionKindSchema,
  finished: z.boolean(),
  itemXp: nonNegIntSchema,
  sessionXp: nonNegIntSchema,
  firstPassXp: nonNegIntSchema,
  totalXp: nonNegIntSchema,
  newlyPassed: z.boolean(),
  countedStreakDay: z.boolean(),
  currentStreak: nonNegIntSchema,
  dailyGoal: dailyGoalProgressSchema,
});

/** Strict Zod schema for the `GET /api/me/summary` JSON payload. */
export const meSummaryResponseSchema = z.strictObject({
  summary: learningSummarySchema,
  sessionOutcome: sessionOutcomeSchema.optional(),
});

export type MeSummaryResponse = z.infer<typeof meSummaryResponseSchema>;

/** Strict Zod schema for one selected review question from `GET /api/me/review`. */
export const reviewQuestionSpecSchema: z.ZodType<ReviewQuestionSpec> =
  z.strictObject({
    levelId: z.string().min(1),
    seed: z.int().min(0).max(MAX_SEED),
    target: z.string().min(1),
  });

/** Strict Zod schema for the `GET /api/me/review` JSON payload. */
export const meReviewResponseSchema = z.strictObject({
  skillId: z.enum(SKILL_IDS),
  reviewAvailable: z.boolean(),
  itemsAnswered: nonNegIntSchema,
  itemsRequired: z.int().min(1),
  seed: z.int().min(0).max(MAX_SEED),
  questions: z.array(reviewQuestionSpecSchema),
});

export type MeReviewResponse = z.infer<typeof meReviewResponseSchema>;

export type GuestSummaryOptions = Readonly<{
  now?: Date;
  timeZone?: string;
}>;

/**
 * Converts a stored browser `Attempt` into the neutral `LearningAttempt` shape
 * consumed by `src/learning/`, computing its local calendar date at the boundary.
 */
export function attemptToLearningAttempt(
  attempt: Attempt,
  fallbackTimeZone: string,
): LearningAttempt {
  const effectiveZone = attempt.timeZone ?? fallbackTimeZone;
  const localDate = localDateFor(attempt.answeredAt, effectiveZone);
  const answeredAtMs = Date.parse(attempt.answeredAt);

  if (attempt.exercise === "melody") {
    return {
      exercise: "melody",
      levelId: attempt.levelId,
      sessionId: attempt.sessionId,
      sessionKind: attempt.sessionKind,
      localDate,
      answeredAtMs,
      items: attempt.items.map((item) => ({
        asked: item.asked.degree,
        given: item.given,
        correct: item.correct,
      })),
    };
  }

  return {
    exercise: "harmony",
    levelId: attempt.levelId,
    sessionId: attempt.sessionId,
    sessionKind: attempt.sessionKind,
    localDate,
    answeredAtMs,
    items: attempt.items.map((item) => ({
      asked: item.asked.numeral,
      given: item.given,
      correct: item.correct,
    })),
  };
}

/**
 * Computes a `LearningSummary` directly from an array of browser `Attempt`s
 * using the same pure rules module as `GET /api/me/summary`.
 */
export function summarizeGuestAttempts(
  attempts: readonly Attempt[],
  dailyGoal: DailyGoal,
  options: GuestSummaryOptions = {},
): LearningSummary {
  const tz = options.timeZone ?? browserTimeZone();
  const today = localDateFor(options.now ?? new Date(), tz);
  return summarizeLearning({
    attempts: attempts.map((attempt) => attemptToLearningAttempt(attempt, tz)),
    today,
    dailyGoal,
  });
}

/**
 * Computes a guest's `LearningSummary` from `store.attempts()` and
 * `store.dailyGoal()` (never reading `pendingUploads`).
 */
export function summarizeGuestProgress(
  store: GuestStore,
  options: GuestSummaryOptions = {},
): LearningSummary {
  return summarizeGuestAttempts(store.attempts(), store.dailyGoal(), options);
}

/**
 * Computes a guest's per-session XP breakdown and once-per-day streak flag
 * from `store.attempts()`.
 */
export function summarizeGuestSession(
  store: GuestStore,
  sessionId: string,
  options: GuestSummaryOptions = {},
): SessionOutcome {
  const tz = options.timeZone ?? browserTimeZone();
  const today = localDateFor(options.now ?? new Date(), tz);
  return summarizeSessionOutcome({
    attempts: store
      .attempts()
      .map((attempt) => attemptToLearningAttempt(attempt, tz)),
    sessionId,
    today,
    dailyGoal: store.dailyGoal(),
  });
}

/**
 * Selects a guest's 10 deterministic review questions for `skillId` from
 * `store.attempts()`, using the same pure algorithm as `GET /api/me/review`.
 */
export function selectGuestReviewQuestions(
  store: GuestStore,
  skillId: SkillId,
  reviewSeed: number,
  options: GuestSummaryOptions = {},
): readonly ReviewQuestionSpec[] {
  const tz = options.timeZone ?? browserTimeZone();
  const today = localDateFor(options.now ?? new Date(), tz);
  const attempts = store
    .attempts()
    .map((attempt) => attemptToLearningAttempt(attempt, tz));
  const summary = summarizeLearning({
    attempts,
    today,
    dailyGoal: store.dailyGoal(),
  });
  const openLevelIds = Object.values(summary.levels)
    .filter((level) => level.skillId === skillId && level.status !== "locked")
    .map((level) => level.levelId);
  return selectReviewQuestions({
    attempts,
    skillId,
    openLevelIds,
    reviewSeed,
  });
}
