# 0021. Store guest progress under one versioned key, read only through Zod

- **Status:** Proposed
- **Date:** 2026-11-25
- **Decided by:** Luke, approving the agent's Phase 2 plan
- **Phase / brief:** Phase 2, PR 3 (guest storage)

## Context

Phase 2 has no accounts, so a guest's progress lives in the browser. The brief asks for one versioned key, shaped like the future `attempts` and `attempt_items` tables (one attempt per question), a `schemaVersion` and a migration function from day one so Phase 4 can read and upload what is stored, every read and write guarded so a session always carries on, unreadable data kept under a backup key, data with a newer `schemaVersion` left alone, and no data leaving the browser. `AGENTS.md` requires stored data to be parsed with Zod.

## Decision

- **One key, version inside:** everything is stored as JSON under `sonophile.guest`, as `{ schemaVersion: 1, attempts: [...] }`. Each attempt holds its items, which map to `attempt_items` rows by attempt id and position.
- **Fields:** an attempt has `id`, `levelId`, `seed`, `generatorVersion`, `key` (text, such as `"D major"`), `fullyCorrect`, `responseTimeMs`, `cadenceReplays`, `phraseReplays` and `answeredAt` (ISO 8601, UTC). An item has `position` (its place, from 0), `asked` (`degree` and `scalePosition`), `given` and `correct`. The brief's "octave position" is named `scalePosition` so it cannot be confused with the item's `position`.
- **Validation:** strict Zod schemas in `src/progress/schema.ts`. Unknown fields fail validation instead of being dropped, because the store writes back what it reads. Keys and degrees must be text the theory module reads and writes back unchanged; level ids may be any non-empty text, so attempts at retired levels stay readable.
- **Migration:** `migrateGuestProgress` reads only `schemaVersion` first, then applies one step per version up to the current one, then validates. Version 1 is the first, so the chain is empty; tests prove it with a made-up version 0.
- **Reading:** nothing stored, or storage that cannot be read, gives no stored attempts. Data that is not JSON, fails validation or is older with no migration is unreadable and treated as empty. Data at a newer version is ignored. Reading never writes.
- **Writing:** every save re-reads storage, appends, and writes the whole value back, so two open tabs keep each other's attempts. Unreadable data is first copied to `sonophile.guest.unreadable`; if that copy fails, nothing is overwritten. Newer data, and storage whose read threw, are never written. A failed write keeps the attempt in memory and retries it with the next save.
- **Attempt ids:** random version 4 UUIDs from `crypto.getRandomValues`, made in the browser so an upload can be repeated without duplicates. `crypto.randomUUID` exists only on HTTPS and localhost, so it would fail on a phone testing the dev server over the local network.
- **Storage is passed in:** `openGuestStore(() => window.localStorage)`. The function is called inside the guard on every read and write, because in some browsers reading `window.localStorage` throws when storage is blocked. Tests pass a fake that can fail on read or write.
- **Conversion lives here:** `dictationAttempt(result, { id, answeredAt })` turns the engine's record effect into an attempt. The engine stays free of ids and clocks.

## Alternatives considered

- **The version in the key's name (`sonophile.guest.v1`):** a migration would have to find and read old keys, and a newer version's data would sit beside, not in, the current key.
- **One key per attempt:** no single place to check the version, and re-reading for another tab's changes would mean listing keys.
- **IndexedDB:** asynchronous and far more code, for a few kilobytes per session. `localStorage` is enough until Phase 4 moves progress to the server.
- **Stop writing for the rest of the session after the first failed write (the plan's wording):** retrying with the next save costs nothing and saves the attempts as soon as there is room.
- **The conversion in `src/exercises/dictation.ts`, as the plan's layout said:** `src/exercises/` may import only itself and `@/theory`, so it could not return the stored type, and the shape would have to be written twice. Storage depends on exercises, not the other way round.

## Consequences

- Phase 4's upload reads `sonophile.guest` with these schemas and can insert attempts by their own ids.
- Any change to the stored shape needs `GUEST_SCHEMA_VERSION` bumped and a step added to `MIGRATIONS`. Phase 3's minor keys fit version 1 as they are (`"b3"` is a valid degree); chord questions, whose items are not degrees, will need version 2.
- A second unreadable value replaces the first in the backup key.
- If a bug ever wrote an invalid attempt, the next read would find the whole value unreadable and start afresh, with the old value kept in the backup key.
- `src/progress/` is held to 100% coverage, but not to `src/theory/`'s import and no-DOM rules: it uses `crypto`, and it is browser code by nature.
