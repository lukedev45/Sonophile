# 0031. Local-first client outbox and opt-in guest import (storage version 3)

- **Status:** Proposed
- **Date:** 2026-12-02
- **Decided by:** Luke, approving the Phase 4 plan
- **Phase / brief:** Phase 4, PR 6 (syncing, importing and progress on `/practice`)

## Context

When a signed-in user finishes a question, a dropped mobile connection must never lose their attempt. At the same time, attempts practised while signed out belong to the browser until the user explicitly answers "Yes" to importing them ("Add the N questions practised on this device to your account?"). Once the server confirms an attempt, its local copy should be removed so browser storage stays clean and bounded.

## Decision

1. **Bump `sonophile.guest` from schema version 2 to version 3 (`src/progress/`):**
   - Keep one versioned `localStorage` key (`sonophile.guest`, Decision 0021) with three arrays:
     - `attempts`: guest attempts played while signed out (never uploaded without explicit user consent).
     - `pendingUploads`: signed-in attempts saved locally first before calling `POST /api/attempts` with `source: "live"`.
     - `declinedImportIds`: guest attempt UUIDs for which the user chose "No" on import.
   - Add `FROM_2_TO_3` in `MIGRATIONS` so version 1 chains `1 -> 2 -> 3` and version 2 upgrades `2 -> 3` preserving every existing attempt; version 4+ remains untouched.
2. **Outbox and retry rules (`src/progress/sync.ts`, 100% coverage):**
   - Signed-in practice writes to `pendingUploads` first, then immediately flushes in chunks of up to 100 (`SYNC_BATCH_SIZE`) with `source: "live"`.
   - Each `"stored"` or `"duplicate"` result removes that attempt from `pendingUploads`.
   - Each `"rejected"` result also removes that attempt from `pendingUploads` so invalid items are dropped instead of retried forever.
   - Network errors or non-2xx responses leave remaining attempts in `pendingUploads`, retrying automatically on the next saved question, on page load (`/practice` and `/practice/[levelId]`), and on the browser `online` event.
3. **Opt-in guest import (`GuestImportBanner` on `/practice` and `/account`):**
   - Importable attempts are `attempts` excluding `declinedImportIds`.
   - Clicking **Yes** uploads them in chunks of 100 with `source: "import"`, removes settled items from `attempts`, and refreshes server progress.
   - Clicking **No** keeps them in `attempts` locally and records their IDs in `declinedImportIds`, stopping the prompt for that set while still prompting if new guest attempts are played later.
4. **Sign-out warning and `/practice` progress parity:**
   - Signing out on `/account` with items in `pendingUploads` attempts one flush first; if any remain unsent, displays an inline warning with "Sign out anyway" and "Cancel".
   - `/practice` renders progress via the same pure `computeLevelProgress` and `formatLevelProgress` helpers whether signed out (from local `attempts`) or signed in (from `GET /api/progress`).

## Alternatives considered

- **Using one shared array for guest and signed-in attempts:** Would risk auto-uploading guest attempts without consent or blocking signed-in auto-sync after a user declined an earlier guest import. Separate `attempts` and `pendingUploads` arrays keep the consent boundary explicit.
- **Using a second `localStorage` key for the outbox:** Would break Decision 0021's single versioned storage key and complicate atomic migrations across tabs.

## Consequences

- **Good:** Zero data loss on offline/flaky mobile networks; explicit consent for guest imports; local copies cleaned immediately upon server confirmation; 100% unit-test coverage of every sync and failure path with a fake network.
- **Costs / trade-offs:** Every guest storage format change requires updating version assertions in tests and adding a strict migration step (`FROM_2_TO_3`).
- **Follow-up:** PR 7 exercises the full guest-to-account import, cross-device progress, forged-attempt rejection, and account-deletion flows end to end in Playwright.
