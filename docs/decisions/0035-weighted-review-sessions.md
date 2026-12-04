# 0035. Weighted review sessions with per-question vocabularies and server selection

- **Date:** 2026-12-03
- **Status:** Accepted
- **Phase:** 5
- **Decided by:** Luke Devlin

## Context

Phase 5 introduces per-skill review sessions once a person has answered at least 50 items in a skill. Each review is 10 ordinary `(levelId, seed)` questions weighted towards the answers the person misses most often across the skill's last 300 items, drawn from the person's open levels whose recipe can ask the target answer.

Three concrete design issues arise when wiring weighted reviews across guests, accounts and harmony levels:

1. **Rational weights and deterministic PRNG limits.** The brief specifies weights `(timesWrong + 1) / (timesAsked + 2)` and seeded selection through `createRandom(reviewSeed)`. `src/theory/random.ts`'s `weightedPick` requires non-negative integer weights whose sum stays within `MAX_RANGE` (`2,097,152`) so multiplication stays exact across JS engines.
2. **Multi-level harmony reviews vs unchanged server re-checking.** `src/exercises/recheck.ts` validates submitted answers against _that question's_ `levelId` vocabulary (`harmony-major-1` only allows `I`, `IV`, `V`, whereas `harmony-major-4` allows all six chords). Presenting all six chord buttons on a `harmony-major-1` review question would let a person submit `vi` and be rejected by `POST /api/attempts`.
3. **Where signed-in users' attempt histories live.** Guests keep their full history in `sonophile.guest` (`localStorage`), so the browser can run `selectReviewQuestions` locally. Signed-in users keep their authoritative history in PostgreSQL (and may have empty `localStorage` on a new device or after import).

## Decision

1. **Integer-scaled review weights in pure `src/learning/review.ts`.** Scale `(timesWrong + 1) / (timesAsked + 2)` by `REVIEW_WEIGHT_SCALE = 10_000` with integer half-up rounding (`Math.floor((2 * (wrong + 1) * 10_000 + (asked + 2)) / (2 * (asked + 2)))`). Every asked answer has a strictly positive weight in `[33, 10_000]` (sum `<= 70_000 << 2,097,152`), stays 100% integer-exact across engines, and filters candidates by each open level's recipe (`melody.degrees` or `progression.chords`, never merely rendered buttons). Candidate generation is strictly capped at `REVIEW_SESSION_LENGTH * REVIEW_MAX_SEEDS_PER_QUESTION` (2,000 calls), falling back to the starting seed without re-generating.
2. **Per-question vocabularies in `src/exercises/engine.ts`.** Extend `startSession` with an optional `questionVocabularies` list and export `questionVocabulary(session, index)`. Review sessions pass each question's own level vocabulary so `QuestionScreen`, keyboard shortcuts, and `reduceSession` only accept answers valid for that question's `levelId`, while `session.vocabulary` stays the full skill vocabulary for `summarizeSession` mix-up ordering. `recheckAnswers` does not change at all.
3. **Shared pure selector, run locally for guests and via `GET /api/me/review` for accounts.** Signed-in users fetch 10 `(levelId, seed, target)` specs from `GET /api/me/review?skillId=...&seed=...`, which runs the exact same `selectReviewQuestions` over their PostgreSQL attempts without dumping raw attempt history to the client. Review sessions mount at `/practice/review/[skillId]` under `src/app/practice/layout.tsx` so they reuse the single loaded `PlayerProvider` piano, and record attempts with `sessionKind: "review"`.

## Alternatives considered

- **Floating-point weights in `weightedPick`:** Rejected because `src/learning/` forbids engine-dependent floating-point drift and `createRandom().weightedPick` enforces integer weights.
- **Loosening `recheckAnswers` to accept skill-wide vocabularies for review attempts:** Rejected because the brief explicitly keeps `recheckAnswers` unchanged and treats every review question as an ordinary `(levelId, seed)` question; showing only the question's valid chords is also clearer for the musician.
- **Sending all server attempts to the browser so the client can pick signed-in review questions:** Rejected because it sends unnecessary history over the wire and duplicates summary computation; returning 10 `{ levelId, seed, target }` objects from `GET /api/me/review` is tiny, fast and keeps the server as authority.

## Consequences

- Guests and signed-in users receive byte-for-byte identical review questions for the same attempt history and review seed.
- Every review attempt passes `POST /api/attempts` re-checking unchanged, earns item XP + finished-session XP, counts toward the daily streak and daily goal, and never passes or unlocks a level.
- Future adaptive or spaced-repetition review rules can replace or evolve `selectReviewQuestions` in one pure file without touching storage, routes or audio.
