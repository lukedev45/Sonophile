import type { Confusion, ExerciseKind, Skill, SkillId } from "@/exercises";
import type { DailyGoal } from "./constants";
import type { LocalDate } from "./local-date";

/** Whether a session was a single-level run or a weighted skill review. */
export type SessionKind = "level" | "review";

/** Minimal per-item data needed by the pure learning rules. */
export type LearningAttemptItem = Readonly<{
  asked: string;
  given: string;
  correct: boolean;
}>;

/**
 * Neutral attempt shape shared by browser guest storage and PostgreSQL rows.
 * `localDate` and `answeredAtMs` are computed at the boundary so the pure
 * learning module never touches `Date` or `Intl`.
 */
export type LearningAttempt = Readonly<{
  exercise: ExerciseKind;
  levelId: string;
  sessionId: string | null;
  sessionKind: SessionKind;
  localDate: LocalDate;
  /** Epoch milliseconds when answered, used only for chronological ordering. */
  answeredAtMs: number;
  items: readonly LearningAttemptItem[];
}>;

export type LearningSummaryInput = Readonly<{
  attempts: readonly LearningAttempt[];
  skills?: readonly Skill[];
  today: LocalDate;
  dailyGoal?: DailyGoal;
}>;

export type AccuracyStats = Readonly<{
  itemsCorrect: number;
  itemsTotal: number;
  /** Items right as a rounded percentage (halves up), or null with zero items. */
  percent: number | null;
}>;

export type LevelStatus = "locked" | "open" | "passed";

export type LevelSummary = Readonly<{
  levelId: string;
  skillId: SkillId;
  status: LevelStatus;
  /** True for level 1, or once the previous level in the same skill is passed. */
  open: boolean;
  passed: boolean;
  questionsAnswered: number;
  questionsAnswered30d: number;
  sessionsFinished: number;
  bestSessionScore: number | null;
  accuracy30d: AccuracyStats;
  accuracyAllTime: AccuracyStats;
}>;

export type SkillSummary = Readonly<{
  skillId: SkillId;
  /** Levels currently playable in this skill (open or already passed). */
  openLevelIds: readonly string[];
  passedCount: number;
  totalLevels: number;
  itemsAnsweredAllTime: number;
  questionsAnswered30d: number;
  questionsAnsweredAllTime: number;
  accuracy30d: AccuracyStats;
  accuracyAllTime: AccuracyStats;
  topMixUps: readonly Confusion<string>[];
  reviewAvailable: boolean;
}>;

export type DailyGoalProgress = Readonly<{
  target: DailyGoal;
  sessionsToday: number;
  met: boolean;
}>;

export type WeeklyAccuracyBucket = Readonly<{
  startDate: LocalDate;
  endDate: LocalDate;
  itemsCorrect: number;
  itemsTotal: number;
  percent: number | null;
}>;

/** Everything Phase 5 derives from a person's attempts. */
export type LearningSummary = Readonly<{
  totalAttempts: number;
  totalXp: number;
  xpToday: number;
  currentStreak: number;
  longestStreak: number;
  dailyGoal: DailyGoalProgress;
  continueLevelId: string;
  levels: Readonly<Record<string, LevelSummary>>;
  skills: Readonly<Record<string, SkillSummary>>;
  weeklyAccuracy: readonly WeeklyAccuracyBucket[];
}>;

export type SessionOutcomeInput = Readonly<{
  attempts: readonly LearningAttempt[];
  sessionId: string;
  skills?: readonly Skill[];
  today: LocalDate;
  dailyGoal?: DailyGoal;
}>;

/**
 * Exact XP breakdown, pass status and once-per-day streak flag for one session,
 * derived by comparing the summary with and without `sessionId`.
 */
export type SessionOutcome = Readonly<{
  sessionId: string;
  sessionKind: SessionKind;
  finished: boolean;
  itemXp: number;
  sessionXp: number;
  firstPassXp: number;
  totalXp: number;
  newlyPassed: boolean;
  countedStreakDay: boolean;
  currentStreak: number;
  dailyGoal: DailyGoalProgress;
}>;
