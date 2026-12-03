# src/progress

Local browser progress, signed-in upload outbox, guest import syncing, boundary `Intl` local-date conversion, and shared per-level progress calculations. Code outside this folder imports from `index.ts` only.

## The stored format (version 4)

Everything stays under one key, `sonophile.guest`, as JSON with `schemaVersion: 4`:

- `dailyGoal`: guest daily session target (`1`, `2`, or `3`; defaults to `1`).
- `attempts`: guest attempts played while signed out (never uploaded automatically; requires explicit user consent on sign-in). Each attempt carries `sessionKind` (`"level"` or `"review"`) and `timeZone` (the browser's IANA time zone when answered, or `null` for migrated pre-Phase-5 attempts).
- `pendingUploads`: signed-in attempts saved locally first until `POST /api/attempts` confirms (`stored` / `duplicate`) or drops (`rejected`) them.
- `declinedImportIds`: guest attempt UUIDs the user chose not to import on this device, so the prompt stops asking about that set.

## Modules

- `local-date.ts`: boundary `Intl.DateTimeFormat` conversion (`localDateFor`, `isValidTimeZone`, `browserTimeZone`) turning UTC timestamps + IANA time zones into `YYYY-MM-DD` strings for `src/learning/`.
- `schema.ts`: strict Zod schemas (`GUEST_SCHEMA_VERSION = 4`) and `POST /api/attempts` response schemas.
- `migrate.ts`: `migrateGuestProgress` with `FROM_1_TO_2`, `FROM_2_TO_3`, and `FROM_3_TO_4` (chaining `1 -> 2 -> 3 -> 4` and leaving version `5+` untouched).
- `guest-store.ts`: `openGuestStore(() => window.localStorage)` managing `dailyGoal`, `attempts`, `pendingUploads`, and `declinedImportIds` without ever throwing. Unreadable JSON is backed up under `sonophile.guest.unreadable` before starting afresh.
- `level-progress.ts`: pure `computeLevelProgress` shared by `GET /api/progress` and legacy callers.
- `sync.ts`: `flushPendingUploads`, `importGuestAttempts`, and `fetchServerProgress` over injectable `fetch` for 100%-covered fake-network tests.
- `dictation-attempt.ts`, `harmony-attempt.ts`, `attempt-id.ts`: attempt builders and UUID v4 generators.
