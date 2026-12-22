// The public API of guest progress. Code outside src/progress/ imports from
// here, never from the files behind it.

export { newAttemptId, newSessionId } from "./attempt-id";
export { dictationAttempt } from "./dictation-attempt";
export {
  GUEST_PROGRESS_KEY,
  type GuestStore,
  type KeyValueStorage,
  openGuestStore,
  UNREADABLE_PROGRESS_KEY,
} from "./guest-store";
export {
  attemptToLearningAttempt,
  type GuestSummaryOptions,
  learningSummarySchema,
  type MeReviewResponse,
  meReviewResponseSchema,
  type MeSummaryResponse,
  meSummaryResponseSchema,
  reviewQuestionSpecSchema,
  selectGuestReviewQuestions,
  sessionOutcomeSchema,
  summarizeGuestAttempts,
  summarizeGuestProgress,
  summarizeGuestSession,
} from "./guest-summary";
export { harmonyAttempt } from "./harmony-attempt";
export {
  computeLevelProgress,
  type LevelProgress,
  levelProgressSchema,
  type ProgressAttempt,
  type ProgressAttemptItem,
  type ProgressByLevel,
  progressResponseSchema,
} from "./level-progress";
export {
  browserTimeZone,
  isValidTimeZone,
  localDateFor,
  MAX_TIME_ZONE_LENGTH,
} from "./local-date";
export {
  type Migration,
  MIGRATIONS,
  migrateGuestProgress,
  type MigrationResult,
} from "./migrate";
export {
  type Attempt,
  type AttemptItem,
  attemptItemSchema,
  attemptSchema,
  type AttemptUploadResult,
  attemptUploadResultSchema,
  dailyGoalSchema,
  GUEST_SCHEMA_VERSION,
  type GuestProgress,
  guestProgressSchema,
  type HarmonyAttempt,
  type HarmonyAttemptItem,
  harmonyAttemptItemSchema,
  harmonyAttemptSchema,
  MAX_INT4,
  type MelodyAttempt,
  type MelodyAttemptItem,
  melodyAttemptItemSchema,
  melodyAttemptSchema,
  postAttemptsResponseSchema,
  sessionKindSchema,
  timeZoneSchema,
} from "./schema";
export {
  type FetchLike,
  fetchServerProgress,
  fetchServerReview,
  fetchServerSummary,
  flushPendingUploads,
  importGuestAttempts,
  type ServerProgressResult,
  type ServerReviewResult,
  type ServerSummaryResult,
  SYNC_BATCH_SIZE,
  type SyncSummary,
  updateServerDailyGoal,
} from "./sync";
