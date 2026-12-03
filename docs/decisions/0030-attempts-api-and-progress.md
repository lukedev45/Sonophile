# 0030. Idempotent attempts API and pure shared per-level progress

- **Status:** Accepted
- **Date:** 2026-12-02
- **Decided by:** Luke, approving the Phase 4 plan
- **Phase / brief:** Phase 4, PR 5 (attempts API and progress)

## Context

Signed-in users need to submit finished practice questions (both live and imported from guest storage) reliably across dropped networks, and read their per-level progress from any device. The server must never trust client-claimed marks, must stay idempotent under retries, must never leak whether another user owns a given UUID, and must compute the exact same progress numbers that guests compute locally.

## Decision

1. **Idempotent `POST /api/attempts`:**
   - Authenticated only (`401`), requires exact `Origin` match (`403`), requires `Content-Type: application/json` (`415`), enforces a 256 KiB streaming byte cap (`413`), and validates `{ source: "live" | "import", attempts: Attempt[] }` with `1..100` attempts (`400`) reusing `attemptSchema` from `src/progress/schema.ts`.
   - Inserts each attempt under its browser-generated UUID v4 primary key:
     - Already stored for the same user -> `{ id, status: "duplicate" }` (no-op).
     - Already stored for a different user -> `{ id, status: "rejected", reason: "rejected" }` (opaque; reveals nothing about other accounts).
     - Otherwise verifies sequential item positions `0..n-1` and runs `recheckAnswers` (`src/exercises/recheck.ts`). Only server-regenerated `asked`, `askedPosition`, `correct`, `fullyCorrect`, `userId` and `receivedAt` are persisted; client-claimed marks and `asked` fields are discarded.
   - `answeredAt` is kept if within `[receivedAt - 365 days, receivedAt + 5 minutes]`; otherwise clamped to `receivedAt`.
   - Unique-constraint (`P2002`) races from concurrent retries re-check ownership and return `"duplicate"` or opaque `"rejected"` instead of `500`.
2. **Pure shared progress calculation (`src/progress/level-progress.ts`, 100% coverage):**
   - `computeLevelProgress(attempts)` computes `{ questionsAnswered, sessionsFinished, bestSessionScore, lastPractisedAt }` per `levelId`.
   - A session is finished once it contains at least `SESSION_LENGTH` (10) attempts at that level; its percentage score uses the exact `Math.round((100 * correct) / total)` formula from `summarizeSession`.
   - `GET /api/progress` enforces session auth (`401`), rejects cross-origin `Origin` or `Sec-Fetch-Site: cross-site` (`403`) while allowing normal same-origin browser `GET` requests that omit `Origin`, queries the signed-in user's server-checked attempts, and returns `{ levels: computeLevelProgress(rows) }` with `Cache-Control: no-store`.
   - No `user_progress` or `user_stats` cache tables are added.

## Alternatives considered

- **Requiring `Origin` and `Content-Type: application/json` on `GET /api/progress`:** Browsers do not send `Origin` or a request `Content-Type` on same-origin `GET` requests. Checking `Origin` whenever present plus `Sec-Fetch-Site: cross-site` protects cross-origin access without breaking standard browser `GET` fetches.
- **Rejecting an entire batch if one attempt fails re-checking:** Would cause one corrupted offline attempt to block every valid attempt behind it in the client outbox. Returning per-attempt `{ stored | duplicate | rejected }` lets the client drop rejected items and confirm stored/duplicate ones independently.

## Consequences

- **Good:** Sending the same batch twice changes nothing; forged marks are always stored with the server's real marks; guests and signed-in users see identical progress numbers; no cache tables can drift out of sync with `attempts`.
- **Costs / trade-offs:** Recomputing progress scans a user's `attempts` rows on `GET /api/progress`, indexed on `(user_id, level_id)` (Phase 5 revisits caching only if a measured query for 10,000 attempts exceeds 100 ms).
- **Follow-up:** PR 6 builds the client outbox, opt-in guest import prompt, and `/practice` progress display on top of `POST /api/attempts`, `GET /api/progress`, and `computeLevelProgress`.
