// The public API of guest progress. Code outside src/progress/ imports from
// here, never from the files behind it.

export { newAttemptId } from "./attempt-id";
export { dictationAttempt } from "./dictation-attempt";
export {
  GUEST_PROGRESS_KEY,
  type GuestStore,
  type KeyValueStorage,
  openGuestStore,
  UNREADABLE_PROGRESS_KEY,
} from "./guest-store";
export {
  type Migration,
  MIGRATIONS,
  migrateGuestProgress,
  type MigrationResult,
} from "./migrate";
export {
  type Attempt,
  type AttemptItem,
  attemptSchema,
  GUEST_SCHEMA_VERSION,
  type GuestProgress,
  guestProgressSchema,
} from "./schema";
