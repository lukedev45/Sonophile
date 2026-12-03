# 0032. Derive Phase 5 learning rules in a pure `src/learning/` module without cache tables

- **Status:** Proposed
- **Date:** 2026-12-03
- **Decided by:** Luke, approving the Phase 5 plan
- **Phase / brief:** Phase 5, PR 1 (the rules module)

## Context

Phase 5 adds level unlocks, a Continue target, XP, daily streaks, daily goals, 30-day and all-time accuracy, top mix-ups, an 8-week accuracy strip, and review eligibility. Guests (from `localStorage`) and signed-in accounts (from PostgreSQL) must always see identical numbers for the same attempts, and imported guest history must earn its XP and streak with zero migration code. The original build plan sketched `user_progress` and `user_stats` tables, which would duplicate state derived from `attempts`.

## Decision

1. **Pure `src/learning/` folder beside `src/exercises/`:**
   - Held to the same tooling rules as `src/theory/` and `src/exercises/` (Decisions 0012, 0013, 0019):
     - ESLint allows imports only from sibling files (`./name`), `@/exercises`, and `@/theory` (plus `vitest` and `fast-check` in tests).
     - `pureModuleRules` bans `Date`, `Intl`, `performance`, `crypto`, `Math.random`, inexact `Math.*`, `**`, `import()`, and `TSImportType`.
     - `tsconfig.pure.json` compiles `src/learning/**/*.ts` with `lib: ["ES2022"]` and `types: []` (no DOM or Node globals).
     - `vitest.config.mts` enforces 100% line, branch, function and statement coverage.
   - All numeric thresholds live as named constants in `src/learning/constants.ts` (pass mark `80%`, XP `1 / 5 / 10`, daily goal `1 / 2 / 3` default `1`, accuracy window `30` days, mix-up window `300` items / top `5`, `8` rolling 7-day buckets, `50`-item review threshold, `10`-question review length, `200` max seeds/question).
2. **Everything derived from attempts; no `user_progress` or `user_stats` cache tables:**
   - `summarizeLearning` takes neutral `LearningAttempt` records (carrying boundary-computed `localDate: "YYYY-MM-DD"` and integer `answeredAtMs`), `skills`, `today`, and `dailyGoal`, and returns the complete `LearningSummary`.
   - `summarizeSessionOutcome` diffs `summarizeLearning` with and without a given `sessionId` so the session summary's XP breakdown always equals the exact change in total XP and the streak notice triggers only on the session that counts the day.
   - Cache tables stay out of scope unless a measured server query for 10,000 attempts exceeds 100 ms (checked in PR 3).
3. **Rule refinements approved for edge cases:**
   - **Level vs review sessions:** `sessionKind: "level"` finishes at `level.sessionLength` attempts for that level; `sessionKind: "review"` finishes at `REVIEW_SESSION_LENGTH` (10) attempts across the skill under one `sessionId` (counting for +5 session XP, streak day, and daily goal, never for level passing or `bestSessionScore`).
   - **Monotonicity of finished sessions:** a finished session's score and completion day are locked to its first `requiredLength` attempts chronologically, so appending later attempts can never un-pass a level, shift a past streak day, or lower total XP.
   - **Open levels:** `open(i) = (i === 0) || passed(i - 1)`, with any already-passed level (e.g. imported from Phase 4 before locks existed) staying playable (`status: "passed"`).
   - **Stats windows:** both 30-day (`[today - 29, today]`) and all-time accuracy/question counts are reported per level and per skill; the 8-week accuracy strip uses 8 rolling 7-day buckets ending on `today`.
   - **Pure civil calendar math:** `src/learning/local-date.ts` uses integer Gregorian civil-date formulas rather than `Date` or `Intl`.

## Alternatives considered

- **Materialised `user_progress` and `user_stats` tables updated on every attempt write:** Would duplicate rules between SQL/server mutations and guest browser code, require backfill logic on guest import and rule edits, and risk cache drift. Recomputing from `attempts` keeps one pure source of truth.
- **Putting learning rules inside `src/progress/`:** `src/progress/` already handles Zod storage schemas, `localStorage`, and `fetch` syncing, which depend on browser/DOM APIs and `Date`/`Intl`. Keeping `src/learning/` separate lets `tsconfig.pure.json` and ESLint enforce strict purity and determinism.
- **Monday–Sunday calendar weeks for the 8-week strip:** Leaves the current week partially filled (1 to 7 days) and adds locale ambiguity (Sunday vs Monday start). Rolling 7-day buckets ending `today` give eight equal 7-day windows.

## Consequences

- **Good:** Guests and signed-in accounts run the exact same 100%-covered pure functions; imported guest history immediately produces accurate XP, streaks, unlocks and stats; changing any rule constant updates the entire app consistently.
- **XP is derived, not snapshotted:** Changing a scoring or XP rule changes everyone's totals, past included. That is acceptable before there are real users; before introducing leaderboards or competitive features, either version the rules or store XP as awarded.
- **Guest history is browser-originated:** Because guest attempts live in `localStorage` before import, a determined person could craft a fake local history to inflate their own streak. That only flatters that person while Sonophile has no leaderboards or social features.
- **Follow-up:** PR 2 adds boundary `Intl` local-date conversion, guest storage v4, and the additive database columns (`time_zone`, `session_kind`, `daily_goal`); PR 3 wires `summarizeLearning` into `GET /api/me/summary` and benchmarks 10,000 attempts.
