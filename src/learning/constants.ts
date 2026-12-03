// Phase 5 learning rules: every numeric threshold lives here as a named
// constant so Luke can adjust any rule in one place.

/** Minimum percentage score (0–100, halves rounded up) to pass a level session. */
export const PASS_SCORE_PERCENT = 80;

/** XP awarded for each item answered correctly. */
export const XP_PER_CORRECT_ITEM = 1;

/** XP awarded when a session (level or review) finishes. */
export const XP_PER_FINISHED_SESSION = 5;

/** One-time XP bonus the first time a level is passed. */
export const XP_FIRST_LEVEL_PASS = 10;

/** Supported daily session goal targets. */
export const DAILY_GOAL_OPTIONS = [1, 2, 3] as const;

/** A valid daily session goal: 1, 2 or 3 finished sessions per local day. */
export type DailyGoal = (typeof DAILY_GOAL_OPTIONS)[number];

/** Daily session goal used before a visitor picks another option. */
export const DEFAULT_DAILY_GOAL: DailyGoal = 1;

/** Rolling local-day window (inclusive of today) used for 30-day accuracy. */
export const ACCURACY_WINDOW_DAYS = 30;

/** Recent items per skill considered for top mix-ups and review weighting. */
export const MIXUP_WINDOW_ITEMS = 300;

/** Maximum number of common mix-ups reported per skill on /stats. */
export const TOP_MIXUPS_LIMIT = 5;

/** Number of rolling 7-day buckets in the /stats weekly accuracy strip. */
export const WEEKLY_STRIP_WEEKS = 8;

/** Length of each rolling bucket in the weekly accuracy strip. */
export const DAYS_PER_WEEK = 7;

/** Minimum items answered in a skill before its Review session unlocks. */
export const REVIEW_MIN_ITEMS = 50;

/** Questions in one Review session. */
export const REVIEW_SESSION_LENGTH = 10;

/** Maximum candidate seeds tried per review question before falling back. */
export const REVIEW_MAX_SEEDS_PER_QUESTION = 200;

/**
 * Integer multiplier that maps rational review weights `(wrong + 1) / (asked + 2)`
 * into positive integers for `createRandom().weightedPick` without losing
 * determinism or approaching `MAX_RANGE` (2,097,152).
 */
export const REVIEW_WEIGHT_SCALE = 10_000;
