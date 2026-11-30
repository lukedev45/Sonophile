# src/progress

A guest's progress, kept in the browser until Phase 4 adds accounts. Code outside this folder imports from `index.ts` only. Nothing here sends data anywhere: no network calls, no analytics.

## The stored format

Everything is stored under one key, `sonophile.guest`, as JSON. The version is inside the value, so a migration rewrites that one value in place. The shape matches the `attempts` and `attempt_items` tables Phase 4 will add: one attempt per question, discriminated by `exercise` (`"melody"` or `"harmony"`), each holding its items.

```json
{
  "schemaVersion": 2,
  "attempts": [
    {
      "id": "0b6f6c2e-3f51-4c2a-9d3e-6a1c2b7e4f10",
      "sessionId": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      "exercise": "melody",
      "levelId": "melody-major-5",
      "seed": 123456,
      "generatorVersion": 1,
      "key": "D major",
      "instrument": "piano",
      "fullyCorrect": false,
      "responseTimeMs": 4210,
      "cadenceReplays": 1,
      "questionReplays": 2,
      "answeredAt": "2026-11-25T09:30:00.000Z",
      "items": [
        {
          "position": 0,
          "asked": { "degree": "3", "scalePosition": 2 },
          "given": "3",
          "correct": true
        },
        {
          "position": 1,
          "asked": { "degree": "2", "scalePosition": 1 },
          "given": "3",
          "correct": false
        },
        {
          "position": 2,
          "asked": { "degree": "1", "scalePosition": 0 },
          "given": "1",
          "correct": true
        }
      ]
    },
    {
      "id": "5c8e9a1b-4d2f-4e3a-8b7c-1d2e3f4a5b6c",
      "sessionId": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      "exercise": "harmony",
      "levelId": "harmony-major-5",
      "seed": 7890,
      "generatorVersion": 1,
      "key": "G major",
      "instrument": "piano",
      "fullyCorrect": false,
      "responseTimeMs": 5340,
      "cadenceReplays": 0,
      "questionReplays": 1,
      "answeredAt": "2026-11-30T14:15:00.000Z",
      "items": [
        {
          "position": 0,
          "asked": { "numeral": "I" },
          "given": "I",
          "correct": true
        },
        {
          "position": 1,
          "asked": { "numeral": "IV" },
          "given": "V",
          "correct": false
        },
        {
          "position": 2,
          "asked": { "numeral": "V" },
          "given": "V",
          "correct": true
        }
      ]
    }
  ]
}
```

- `id` is a random version 4 UUID made in the browser, so an attempt keeps its id when it is uploaded.
- `sessionId` is a random version 4 UUID made when a session starts (and again on restart), shared by every attempt in that session; migrated version 1 attempts have `sessionId: null`.
- `exercise` is `"melody"` or `"harmony"` and fixes the item shape: `{ degree, scalePosition }` and a degree for melody, or `{ numeral }` and a roman numeral for harmony.
- `instrument` records the instrument that played the question (from `@/audio`'s `INSTRUMENT_IDS`).
- `seed`, `levelId` and `generatorVersion` are enough to regenerate the question (`makeQuestion`), so the server can re-check it.
- An item's `position` is its place in the question, from 0. `scalePosition` is where an asked note sat (0 the tonic, 7 the tonic an octave up), kept even though marking ignores octave.
- `responseTimeMs` runs from the end of the first question playback to the last answer entered.

## How it is built

- `schema.ts`: the strict Zod schemas (`GUEST_SCHEMA_VERSION = 2`) and inferred types. Unknown fields fail validation instead of being silently dropped and lost when the store writes back. Keys, degrees and roman numerals must be text the theory module reads and writes back unchanged.
- `migrate.ts`: `migrateGuestProgress` brings parsed data up to `GUEST_SCHEMA_VERSION` one step at a time, then validates it. `MIGRATIONS` holds the step from version 1 to version 2 (`exercise: "melody"`, `sessionId: null`, `instrument: "piano"`, `phraseReplays` renamed `questionReplays`, everything else unchanged). Corrupt version 1 data fails strict parsing and is treated as unreadable.
- `guest-store.ts`: `openGuestStore(() => window.localStorage)` gives `save(attempt)` and `attempts()`. Neither ever throws.
- `dictation-attempt.ts` and `harmony-attempt.ts`: turn the engine's record effect (a `QuestionResult`) into a melody or harmony attempt, given an attempt id, session id, instrument and time.
- `attempt-id.ts`: `newAttemptId()` and `newSessionId()`, from `crypto.getRandomValues`, which works on plain HTTP too (unlike `crypto.randomUUID`).

## When storage fails

| What is stored                            | `attempts()` gives                    | `save(attempt)` does                                                            |
| ----------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------- |
| Nothing                                   | attempts kept in memory               | writes a fresh store                                                            |
| Current version (version 2)               | stored attempts, then those in memory | re-reads, appends, writes                                                       |
| Older version (valid version 1)           | as current, once migrated             | writes the migrated data back at version 2 with the new attempt                 |
| Unreadable (bad JSON, bad v1 or v2 shape) | attempts kept in memory               | copies the bad value to `sonophile.guest.unreadable`, then writes a fresh store |
| Newer version (version 3+)                | attempts kept in memory               | nothing: data from a newer app is never overwritten                             |
| Storage blocked, or a read throws         | attempts kept in memory               | nothing: what is stored is unknown, so writing could destroy it                 |

Whenever a write fails (storage full, or the backup could not be written), the attempt is kept in memory and saved with the next attempt that can be. Each save re-reads storage first, so two open tabs do not lose each other's attempts.
