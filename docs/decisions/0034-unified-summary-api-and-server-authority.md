# 0034. Compute account summaries on demand via `GET /api/me/summary` with server authority

- **Status:** Proposed
- **Date:** 2026-12-03
- **Decided by:** Luke, approving the Phase 5 plan
- **Phase / brief:** Phase 5, PR 3 (one summary, browser and server)

## Context

Signed-in users and guests must see identical unlocks, XP, streaks, daily goals, stats and mix-ups for the same attempt history, while keeping the server the sole authority for signed-in accounts (forged client marks and unsent offline attempts must never count as account XP).

## Decision

1. **One pure summary shared by browser and server:**
   - Browser guests run `summarizeGuestProgress` (`src/progress/guest-summary.ts`) over `sonophile.guest` (`attempts` + `dailyGoal`), converting timestamps via `localDateFor` before calling `summarizeLearning` (`src/learning/`).
   - Signed-in accounts call `GET /api/me/summary` (`src/server/summary.ts`), which loads `user.dailyGoal`, `user.timeZone`, and server-checked `attempts` + `attempt_items` from PostgreSQL, converts timestamps via the exact same `localDateFor`, and runs `summarizeLearning`.
2. **Optional `timeZone` and `sessionId` query parameters:**
   - `?timeZone=<IANA>` (validated via `isValidTimeZone`, `400` if unknown) supplies `today`'s local date and fallback zone for legacy `time_zone IS NULL` rows even before a user submits their first Phase 5 attempt, falling back to `user.timeZone ?? "UTC"` when omitted.
   - `?sessionId=<uuidv4>` (validated via Zod, `400` if invalid) runs `summarizeSessionOutcome` on the already-loaded attempt rows so the session summary screen gets an exact server-authoritative XP breakdown and once-per-day streak flag without extra queries or client/server race conditions.
3. **Server authority & outbox separation (`useLearningSummary`):**
   - For signed-in users, `useLearningSummary` flushes `pendingUploads` first, reports any remaining unsent attempts strictly via `pendingUploadCount` ("waiting to sync"), and displays XP/streak/unlocks exclusively from `GET /api/me/summary`.
   - `GET /api/progress` remains intact during Phase 5 for backward compatibility.

## Alternatives considered

- **Optimistically folding `pendingUploads` into signed-in account XP:** Violates the brief's server-authority rule ("unsent local attempts show as 'waiting to sync', not as XP") and could show XP that drops if a server re-check rejects or re-marks an attempt.
- **Computing session XP breakdown in the browser from pre/post snapshots:** Prone to race conditions if another tab or initial summary load finishes mid-session. Computing `sessionOutcome` server-side from the same loaded attempt set eliminates that race.

## Consequences

- **Good:** Integration tests prove byte-for-byte parity between `summarizeGuestProgress` and `GET /api/me/summary`, including across `Pacific/Auckland` day boundaries and legacy `timeZone: null` rows; forged marks earn 0 XP; no cache tables can drift.
- **Follow-up:** PR 4, PR 5 and PR 6 build `/practice`, landing Continue card, header/session XP & streak UI, and `/stats` directly on `useLearningSummary`.
