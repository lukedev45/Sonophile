# 0024. Bump guest storage to version 2 with a discriminated attempt union and 1-to-2 migration

- **Status:** Accepted
- **Date:** 2026-11-30
- **Decided by:** Luke, approving the agent's Phase 3 plan
- **Phase / brief:** Phase 3, PR 5 (guest storage version 2)

## Context

Phase 2's guest storage (decision 0021) stored only melodic dictation attempts at `schemaVersion: 1`, with `{ degree, scalePosition }` items and `phraseReplays`. Phase 3 adds chord-and-progression questions whose answers are roman numerals, Phase 5 needs to group attempts by session to compute streaks and unlocks, and the planned guitar feature will record which instrument played each question. Adding `exercise`, `sessionId` and `instrument` now avoids a third storage version before Phase 4's account upload.

## Decision

- **Schema version 2:** `GUEST_SCHEMA_VERSION = 2` in `src/progress/schema.ts`, still stored under `sonophile.guest` as `{ schemaVersion: 2, attempts: [...] }`.
- **Discriminated union on `exercise`:** `attemptSchema` is a `z.discriminatedUnion("exercise", [melodyAttemptSchema, harmonyAttemptSchema])`. Both variants are strict objects (`z.strictObject`), so melody attempts can carry only `{ degree, scalePosition }` items with degree answers and harmony attempts can carry only `{ numeral }` items with roman-numeral answers.
- **Canonical roman numerals:** `numeral` and harmony `given` must round-trip unchanged through `parseRomanNumeral` and `formatRomanNumeral`, matching how keys and degrees are validated. Non-canonical spellings such as `"viio"` (instead of `"vii°"`) fail validation.
- **Session, instrument and replay fields:** every attempt carries `sessionId` (a version 4 UUID made when a session starts and again on restart, or `null` for attempts migrated from version 1), `instrument` (validated against `INSTRUMENT_IDS` from `@/audio`, never hardcoded by callers outside `src/audio/`), and `questionReplays` (renamed from `phraseReplays` to match the exercise engine).
- **Strict 1-to-2 migration:** `MIGRATIONS` in `src/progress/migrate.ts` gains its first step (`1 -> 2`). It parses version 1 strictly with `v1GuestProgressSchema`, then sets `exercise: "melody"`, `sessionId: null`, `instrument: "piano"` (historical fact: only piano existed in Phase 2) and renames `phraseReplays` to `questionReplays`, keeping every other field and item unchanged. Malformed version 1 data fails migration and is backed up to `sonophile.guest.unreadable` on the next save, just like any other unreadable value.
- **Builders and controller wiring:** `harmonyAttempt` sits beside `dictationAttempt` in `src/progress/`. Both take `{ id, sessionId, instrument, answeredAt }`. `createExerciseController` generates a fresh `sessionId` via `newSessionId()` on each session start (including `restart()` / Again) and passes `player.instrument`.

## Alternatives considered

- **One flat attempt schema with a union `asked` field:** would allow malformed combinations such as `exercise: "melody"` with `{ numeral: "I" }` items, and force every consumer to narrow item types manually.
- **Wait until Phase 5 for `sessionId` and Later for `instrument`:** would force a second migration (version 2 to 3) across both local guest storage and Phase 4's upload format.
- **Hardcode `instrument: "piano"` inside `dictationAttempt` and `harmonyAttempt`:** breaks `AGENTS.md`'s rule that nothing outside `src/audio/` assumes piano; passing `player.instrument` from the controller keeps the storage builders instrument-agnostic while only the historical 1-to-2 migration records `"piano"`.
- **Lenient version 1 migration that salvages partially valid records:** risks silently dropping unknown or corrupted fields when the store rewrites version 2 back to `localStorage`. Strict parsing plus backup to `sonophile.guest.unreadable` preserves decision 0021's safety guarantee.

## Consequences

- Existing version 1 guests keep all their attempts transparently: reading migrates in memory without writing, and the next save rewrites `sonophile.guest` at version 2.
- Data from a newer schema version (version 3+) is still left untouched, never overwritten or backed up.
- PR 6 can wire harmony into the practice controller using `harmonyAttempt` without changing storage again.
- Phase 4's server upload can parse `sonophile.guest` directly with `guestProgressSchema` and distinguish melody and harmony items cleanly.
