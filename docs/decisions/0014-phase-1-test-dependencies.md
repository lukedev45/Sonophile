# 0014. Pin settled releases of the Phase 1 test dependencies

- **Status:** Accepted
- **Date:** 2026-11-19
- **Decided by:** Luke, choosing between options the agent proposed
- **Phase / brief:** Phase 1, Brief 1.1

## Context

Brief 1.1 expects three dev dependencies: `fast-check` for property tests, `@vitest/coverage-v8` for coverage, and optionally `tonal` for a cross-check. The version policy is to check current versions and pin them exactly. Checking the npm registry on 2026-11-19:

| Package               | Latest | Released   | Previous | Released   |
| --------------------- | ------ | ---------- | -------- | ---------- |
| `fast-check`          | 4.10.3 | 2026-11-18 | 4.10.2   | 2026-09-19 |
| `tonal`               | 6.7.1  | 2026-11-18 | 6.5.1    | 2026-10-14 |
| `@vitest/coverage-v8` | 5.1.1  | 2026-11-18 | 5.1.0    | 2026-11-02 |

Compromised or broken npm releases are usually found and pulled within days, so a release one day old carries more risk than one that has been out for weeks.

## Decision

Pin, as dev dependencies only:

- `fast-check` **4.10.2** and `tonal` **6.5.1**, the newest releases that had been out for over a month, rather than the day-old latest.
- `@vitest/coverage-v8` **5.1.0**, because it declares the exact Vitest version as a peer dependency and Vitest is pinned at 5.1.0 (decision 0001). Moving to 5.1.1 means upgrading Vitest too.
- `tonal` is used only by `test/crosscheck/tonal.test.ts`; lint rejects it anywhere in `src/` (decision 0012). Its own `@tonaljs/*` dependencies are pinned exactly by tonal.

## Alternatives considered

- **The latest of each (fast-check 4.10.3, tonal 6.7.1):** follows the policy literally, but takes releases that had had no time to be checked.
- **No tonal cross-check:** one fewer dependency, but the spec cases and property tests would be the only check, and they share the agent's understanding of the conventions.

## Consequences

- When adding a dependency, check its release date as well as its version, and prefer a release that has been out for at least a week or two.
- None of these are in the production image's runtime dependencies.
