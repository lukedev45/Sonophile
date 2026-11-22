# 0013. Enforce 100% coverage of `src/theory/` through `pnpm test`

- **Status:** Accepted
- **Date:** 2026-11-19
- **Decided by:** Luke, choosing between options the agent proposed
- **Phase / brief:** Phase 1, Brief 1.1

## Context

Brief 1.1 requires 100% line, branch, function and statement coverage of `src/theory/`, enforced in CI. Both `ci.yml` and `deploy.yml` run `pnpm test`, and decision 0010 requires them to stay in step.

## Decision

- `pnpm test` is `vitest run --coverage`.
- `vitest.config.mts` measures coverage with `@vitest/coverage-v8` over `src/theory/**/*.ts` only, excluding tests (`*.test.ts`) and test helpers (`*.testutil.ts`), with all four thresholds at 100. Vitest exits non-zero below any threshold, so `pnpm test` fails.
- No workflow file changes: both workflows already run `pnpm test`.

## Alternatives considered

- **A separate `pnpm test:coverage` script and a new step in both workflows:** keeps `pnpm test` fast for focused runs, but adds a step that must be kept identical in two workflow files, and a local `pnpm test` would no longer show what CI enforces.

## Consequences

- `pnpm test` always reports coverage, and is a little slower (the whole suite took about 4 to 5.5 s on 2026-11-19).
- Running one file with `pnpm test path/to/file` fails the threshold, because the rest of `src/theory/` is not run. Use `pnpm vitest path/to/file` for focused runs.
- Coverage below 100% blocks deploys too, since `deploy.yml` re-runs `pnpm test`.
- `@vitest/coverage-v8` must always be the same version as `vitest`, which it declares as an exact peer dependency.
