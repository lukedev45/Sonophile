# src/learning

Pure Phase 5 learning rules: sessions, level passes, unlocks, Continue selection, XP, daily streaks, daily goal progress, 30-day and all-time accuracy, top mix-ups, rolling 8-week accuracy, and review availability. Shared unchanged between browser (guests) and server (`GET /api/me/summary`). Code outside this folder imports from `index.ts` only.

## Rules enforced by tooling

- **Imports:** files here may import only sibling files (`./name`), `@/exercises`, and `@/theory`. Tests may also import `vitest` and `fast-check`.
- **Determinism:** the same ESLint rules as `src/theory/` and `src/exercises/`: no `Math.random`, `Date`, `Intl`, `performance`, `crypto`, `**`, or inexact `Math` functions. Local dates (`YYYY-MM-DD`) and integer epoch timestamps (`answeredAtMs`) are computed at the boundary and passed in.
- **No browser or Node globals:** `tsconfig.pure.json` type-checks this folder with `lib: ["ES2022"]` and `types: []` as part of `pnpm typecheck`.
- **Coverage:** `pnpm test` enforces 100% line, branch, function and statement coverage.

## How it is built

- `constants.ts`: every numeric rule threshold as a named constant so defaults can be changed in one place.
- `local-date.ts`: pure integer civil-calendar arithmetic (`YYYY-MM-DD` parsing, day addition and differences) without `Date` or `Intl`.
- `sessions.ts`: groups attempts by session (`level` sessions finish at `level.sessionLength` attempts at that level; `review` sessions finish at `REVIEW_SESSION_LENGTH` attempts across the skill), scores each session with halves rounded up, and locks each finished session's score and completion day to its first `requiredLength` attempts so appending attempts never un-passes a level or lowers XP.
- `streaks.ts`: computes current and longest consecutive-day streaks with no streak freezes (a streak ending yesterday still counts today; one ending two days ago is 0).
- `stats.ts`: computes rounded item accuracy, canonical skill vocabularies, top 5 mix-ups over the skill's last 300 items (ties in vocabulary order), and 8 rolling 7-day accuracy buckets ending today.
- `review.ts`: deterministic weighted review selector (`selectReviewQuestions`) that scores each answer over the skill's last 300 items with integer-scaled `(wrong + 1) / (asked + 2)` weights, filters by open-level recipes, and caps candidate question generation at 2,000 calls per review.
- `summary.ts`: `summarizeLearning` derives the full summary from attempts; `summarizeSessionOutcome` diffs `summarizeLearning` with and without a `sessionId` so the session summary's XP breakdown always equals the exact change in total XP.
