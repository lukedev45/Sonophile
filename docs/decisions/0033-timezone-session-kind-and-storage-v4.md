# 0033. Add boundary `Intl` local dates, guest storage v4 and additive time-zone/goal schema

- **Status:** Proposed
- **Date:** 2026-12-03
- **Decided by:** Luke, approving the Phase 5 plan
- **Phase / brief:** Phase 5, PR 2 (time zone, session kind and daily goal)

## Context

Phase 5's pure `src/learning/` rules module (Decision 0032) never sees `Date` or `Intl`. It needs each attempt's local calendar date (`YYYY-MM-DD`), whether the attempt came from a level session or a review session, and the person's daily goal (1, 2 or 3 sessions). Phase 4 ended on guest storage version 3 (Decision 0031) and migration-first production deploys require every database schema change to stay backward-compatible with the currently running app container.

## Decision

1. **Boundary `Intl` local-date conversion (`src/progress/local-date.ts`):**
   - `isValidTimeZone` rejects empty, whitespace-padded, or oversized (>100 char) strings and validates against `new Intl.DateTimeFormat("en-US", { timeZone })`.
   - `localDateFor(instant, timeZone)` formats via `Intl.DateTimeFormat("en-US-u-ca-gregory", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(...)`, guaranteeing canonical `YYYY-MM-DD` Gregorian dates without locale separator fragility or a date library.
   - `browserTimeZone()` resolves the runtime's IANA zone and falls back safely to `"UTC"`.
2. **Guest storage version 3 → 4 (`src/progress/`):**
   - `GUEST_SCHEMA_VERSION = 4` adds `dailyGoal: 1 | 2 | 3` to `guestProgressSchema`, plus `sessionKind: "level" | "review"` and `timeZone: string | null` to every attempt.
   - `migrate.ts` freezes strict Phase 3–4 (`v23AttemptSchema`) schemas and appends `FROM_3_TO_4` (setting `sessionKind: "level"`, `timeZone: null` on existing `attempts` and `pendingUploads`, and `dailyGoal: 1`), preserving full `1 → 2 → 3 → 4` chaining and leaving version `5+` untouched.
   - `openGuestStore` exposes `dailyGoal()` and `setDailyGoal(goal)` with in-memory fallback when writes fail.
3. **Additive PostgreSQL migration (`20261203133000_phase5_timezone_goal_session_kind`):**
   - Adds `daily_goal INTEGER NOT NULL DEFAULT 1` (`CHECK (daily_goal IN (1, 2, 3))`) and nullable `time_zone TEXT` (`CHECK (time_zone IS NULL OR char_length(time_zone) > 0)`) to `"user"`.
   - Adds `session_kind TEXT NOT NULL DEFAULT 'level'` (`CHECK (session_kind IN ('level', 'review'))`) and nullable `time_zone TEXT` to `attempts`.
   - Defaults allow existing Phase 4 app containers and Better Auth user creation to continue working unchanged during migration-first deploys.
4. **`POST /api/attempts`, data export and `/privacy`:**
   - `POST /api/attempts` accepts `sessionKind` and `timeZone`, rejects any non-null `timeZone` unrecognised by `Intl` with `400`, defaults omitted `sessionKind`/`timeZone` for rolling-deploy safety, and updates `user.timeZone` to the latest non-null `timeZone` observed by `answeredAt`.
   - `GET /api/account/export` includes `user.dailyGoal`, `user.timeZone`, `attempt.sessionKind` and `attempt.timeZone`.
   - `/privacy` documents storing the chosen daily goal, session kind and browser IANA time zone.

## Alternatives considered

- **Adding a date/timezone library (`luxon`, `date-fns-tz`, `Temporal` polyfill):** Unnecessary dependency; Node 26 and modern browsers include full ICU time-zone support in `Intl.DateTimeFormat`.
- **Storing pre-computed `local_date` on `attempts` instead of `time_zone`:** Prevents migrating older attempts cleanly using the person's current zone and obscures what zone produced a date. Storing the raw `answered_at` UTC instant plus `time_zone` preserves exact auditability.

## Consequences

- **Good:** Zero new dependencies; full `1 → 2 → 3 → 4` local storage compatibility; zero-downtime migration compatibility with Phase 4 containers; verified across UK BST spring-forward (28 March 2027) and `Pacific/Auckland`.
- **Follow-up:** PR 3 builds `GET /api/me/summary` and browser guest summary calculation on top of `localDateFor` and these new columns.
