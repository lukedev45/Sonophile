# src/progress

Local browser progress, signed-in upload outbox, guest import syncing, and pure per-level progress calculations shared with the server. Code outside this folder imports from `index.ts` only.

## The stored format (version 3)

Everything stays under one key, `sonophile.guest`, as JSON with `schemaVersion: 3`:

- `attempts`: guest attempts played while signed out (never uploaded automatically; requires explicit user consent on sign-in).
- `pendingUploads`: signed-in attempts saved locally first until `POST /api/attempts` confirms (`stored` / `duplicate`) or drops (`rejected`) them.
- `declinedImportIds`: guest attempt UUIDs the user chose not to import on this device, so the prompt stops asking about that set.

```json
{
  "schemaVersion": 3,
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
        }
      ]
    }
  ],
  "pendingUploads": [],
  "declinedImportIds": []
}
```

## Modules

- `schema.ts`: strict Zod schemas (`GUEST_SCHEMA_VERSION = 3`) and `POST /api/attempts` response schemas.
- `migrate.ts`: `migrateGuestProgress` with `FROM_1_TO_2` and `FROM_2_TO_3` (chaining `1 -> 2 -> 3` and leaving version `4+` untouched).
- `guest-store.ts`: `openGuestStore(() => window.localStorage)` managing `attempts`, `pendingUploads`, and `declinedImportIds` without ever throwing. Unreadable JSON is backed up under `sonophile.guest.unreadable` before starting afresh.
- `level-progress.ts`: pure `computeLevelProgress` shared by `GET /api/progress` and `/practice`.
- `sync.ts`: `flushPendingUploads`, `importGuestAttempts`, and `fetchServerProgress` over injectable `fetch` for 100%-covered fake-network tests.
- `dictation-attempt.ts`, `harmony-attempt.ts`, `attempt-id.ts`: attempt builders and UUID v4 generators.
