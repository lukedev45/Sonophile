# src/progress

A guest's progress, kept in the browser until Phase 4 adds accounts. Code outside this folder imports from `index.ts` only. Nothing here sends data anywhere: no network calls, no analytics.

## The stored format

Everything is stored under one key, `sonophile.guest`, as JSON. The version is inside the value, so a migration rewrites that one value in place. The shape matches the `attempts` and `attempt_items` tables Phase 4 will add: one attempt per question, each holding its items.

```json
{
  "schemaVersion": 1,
  "attempts": [
    {
      "id": "0b6f6c2e-3f51-4c2a-9d3e-6a1c2b7e4f10",
      "levelId": "melody-major-5",
      "seed": 123456,
      "generatorVersion": 1,
      "key": "D major",
      "fullyCorrect": false,
      "responseTimeMs": 4210,
      "cadenceReplays": 1,
      "phraseReplays": 2,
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
    }
  ]
}
```

- `id` is a random version 4 UUID made in the browser, so an attempt keeps its id when it is uploaded.
- `seed`, `levelId` and `generatorVersion` are enough to regenerate the question (`makeQuestion`), so the server can re-check it.
- An item's `position` is its place in the question, from 0. `scalePosition` is where the asked note sat (0 the tonic, 7 the tonic an octave up), kept even though marking ignores octave.
- `responseTimeMs` runs from the end of the first phrase playback to the last note entered.

## How it is built

- `schema.ts`: the Zod schemas and the types inferred from them. Objects are strict, so an unknown field fails validation instead of being silently dropped and then lost when the store writes back. Keys and degrees must be text the theory module reads and writes back unchanged.
- `migrate.ts`: `migrateGuestProgress` brings parsed data up to `GUEST_SCHEMA_VERSION` one step at a time, then validates it. Version 1 is the first, so `MIGRATIONS` is empty; the tests prove the chain with a made-up version 0.
- `guest-store.ts`: `openGuestStore(() => window.localStorage)` gives `save(attempt)` and `attempts()`. Neither ever throws.
- `dictation-attempt.ts`: turns the engine's record effect (a `QuestionResult`) into an attempt, given an id and the time.
- `attempt-id.ts`: `newAttemptId()`, from `crypto.getRandomValues`, which works on plain HTTP too (unlike `crypto.randomUUID`).

## When storage fails

| What is stored                    | `attempts()` gives                    | `save(attempt)` does                                                            |
| --------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------- |
| Nothing                           | attempts kept in memory               | writes a fresh store                                                            |
| Current version                   | stored attempts, then those in memory | re-reads, appends, writes                                                       |
| Older version                     | as current, once migrated             | writes the migrated data back with the new attempt                              |
| Unreadable (bad JSON or shape)    | attempts kept in memory               | copies the bad value to `sonophile.guest.unreadable`, then writes a fresh store |
| Newer version                     | attempts kept in memory               | nothing: data from a newer app is never overwritten                             |
| Storage blocked, or a read throws | attempts kept in memory               | nothing: what is stored is unknown, so writing could destroy it                 |

Whenever a write fails (storage full, or the backup could not be written), the attempt is kept in memory and saved with the next attempt that can be. Each save re-reads storage first, so two open tabs do not lose each other's attempts.
