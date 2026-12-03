# 0027. Re-check submitted answers by regenerating questions in `src/exercises/`

- **Status:** Accepted
- **Date:** 2026-12-02
- **Decided by:** Luke, approving the Phase 4 implementation plan
- **Phase / brief:** Phase 4, PR 2 (re-checking answers)

## Context

Phase 4 introduces user accounts and persistent server-side progress. Attempts are produced in the browser (including offline and during guest practice that is later imported) and sent to the server via `POST /api/attempts`. The server must never trust a client's claim that an answer was right, nor trust the client's `asked` values, while still keeping guest and signed-in question generation identical and offline-capable.

## Decision

1. **Pure `recheckAnswers` function in `src/exercises/recheck.ts`:**
   - Takes `{ levelId, seed, generatorVersion, key, given, exercise? }` — deliberately excluding client-claimed `correct`, `fullyCorrect` and `asked` fields from its input type.
   - Validates in deterministic order and returns a discriminated union (`{ ok: true, question, marks, fullyCorrect }` or `{ ok: false, reason, message }`):
     1. `unsupported_generator_version` (`generatorVersion !== QUESTION_GENERATOR_VERSION`)
     2. `seed_out_of_range` (`seed` not an integer in `[0, MAX_SEED]`)
     3. `unknown_level` (`levelId` not in `LEVELS`)
     4. `exercise_mismatch` (optional `exercise` differs from the level's exercise)
     5. Regenerates `question = questionForLevel(level, seed)`
     6. `key_mismatch` (`formatKey(question.key) !== key`)
     7. `wrong_answer_count` (`given.length !== question.answers.length`)
     8. `invalid_answer` (any item in `given` is outside the level's exact answer vocabulary: `degreeAnswers(level.mode)` for melody, `harmonyAnswers(level)` for harmony)
   - Calls `markAnswers(question.answers, given)` to compute authoritative per-item marks and `fullyCorrect`.
2. **Same pure-module rules as `src/theory/`:** Held to `tsconfig.pure.json` (no DOM or Node globals), ESLint determinism checks, and 100% test coverage including `fast-check` property tests across all levels and seeds.
3. **Explicit trust boundary:**
   - Because seeds and the pure generator live in the client bundle (required for offline practice, guest mode, and zero-latency playback), a determined user can inspect the client code and compute the expected answers for any seed before submitting.
   - Server-side re-checking therefore stops **forged marks** (claiming a wrong answer was right), **fabricated questions** (mismatched keys, wrong item counts, out-of-vocabulary answers, unknown levels, invalid seeds), and **corrupted/buggy client payloads**. It does **not** prevent a determined user from cheating by running the generator locally.
   - That trade-off is acceptable while Sonophile is a personal ear-training tool with no competitive features. If leaderboards or public rankings are added in a later phase, competitive sessions will require server-issued challenges where the server withholds the seed or answer key until submission.

## Alternatives considered

- **Server-generated questions for every attempt:** Eliminates client-side seed visibility, but breaks offline practice, adds a network round trip to every question, and splits guest mode from signed-in mode. Overkill without leaderboards.
- **Putting re-checking in `src/server/`:** Would duplicate vocabulary/level dispatch logic and prevent sharing or testing it under the pure 100%-coverage rules in `src/exercises/`.
- **Throwing exceptions on invalid input:** Forces API routes to catch and map heterogeneous `Error` subclasses (`UnknownLevelError`, `RangeError`). A typed discriminated union makes every rejection reason explicit, exhaustive and directly serialisable as an API per-attempt rejection reason.

## Consequences

- **Good:** One pure function runs unchanged in Node and the browser, guarantees 100% test coverage across every rejection path and every level, and gives `POST /api/attempts` (PR 5) authoritative `question`, `marks`, and `fullyCorrect` values with zero trust in client flags.
- **Costs / trade-offs:** Anyone modifying `LEVELS` or the generators must bump `QUESTION_GENERATOR_VERSION` (already enforced by `question-goldens.test.ts`), and older generator versions are rejected until multi-version replay is explicitly implemented if ever needed.
- **Follow-up:** PR 5 calls `recheckAnswers` for every submitted attempt in `POST /api/attempts` and stores only its regenerated `asked`, `askedPosition`, `correct`, and `fullyCorrect` values.
