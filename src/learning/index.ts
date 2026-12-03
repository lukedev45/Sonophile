// The public API of the learning rules module. Code outside src/learning/
// imports from here, never from the files behind it.

export {
  ACCURACY_WINDOW_DAYS,
  DAILY_GOAL_OPTIONS,
  type DailyGoal,
  DAYS_PER_WEEK,
  DEFAULT_DAILY_GOAL,
  MIXUP_WINDOW_ITEMS,
  PASS_SCORE_PERCENT,
  REVIEW_MAX_SEEDS_PER_QUESTION,
  REVIEW_MIN_ITEMS,
  REVIEW_SESSION_LENGTH,
  REVIEW_WEIGHT_SCALE,
  TOP_MIXUPS_LIMIT,
  WEEKLY_STRIP_WEEKS,
  XP_FIRST_LEVEL_PASS,
  XP_PER_CORRECT_ITEM,
  XP_PER_FINISHED_SESSION,
} from "./constants";
export {
  addDays,
  civilFromDays,
  daysFromCivil,
  diffDays,
  isValidLocalDate,
  type LocalDate,
  type ParsedLocalDate,
  parseLocalDate,
} from "./local-date";
export {
  askableAnswersForLevel,
  reviewAnswerWeight,
  type ReviewQuestionSpec,
  selectReviewQuestions,
  type SelectReviewQuestionsInput,
} from "./review";
export {
  extractFinishedSessions,
  type ExtractedSessions,
  type FinishedSession,
  type LevelSessionTotals,
} from "./sessions";
export {
  computeAccuracy,
  computeTopMixUps,
  computeWeeklyAccuracy,
  skillVocabulary,
} from "./stats";
export { computeStreaks, type StreakSummary } from "./streaks";
export { summarizeLearning, summarizeSessionOutcome } from "./summary";
export type {
  AccuracyStats,
  DailyGoalProgress,
  LearningAttempt,
  LearningAttemptItem,
  LearningSummary,
  LearningSummaryInput,
  LevelStatus,
  LevelSummary,
  SessionKind,
  SessionOutcome,
  SessionOutcomeInput,
  SkillSummary,
  WeeklyAccuracyBucket,
} from "./types";
