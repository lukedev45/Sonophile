# 0019. Hold `src/exercises/` to `src/theory/`'s rules, with no DOM or Node types

- **Status:** Proposed
- **Date:** 2026-11-24
- **Decided by:** Luke, approving the agent's Phase 2 plan
- **Phase / brief:** Phase 2, PR 1 (levels and seeded questions)

## Context

The Phase 2 brief puts the exercise engine beside the theory module so the server can reuse it in Phase 4: pure TypeScript, with no React, Tone.js or browser globals, proved by a lint rule or a test. Questions must also be deterministic, like the melody generator (decision 0017).

Decision 0012 noted that lint cannot catch browser and Node globals (`window`, `process`, `setTimeout`) in `src/theory/`, because they are not imports, and left them to code review.

## Decision

- **Imports:** in `eslint.config.mjs`, files in `src/exercises/` may import only sibling files (`./name`) and exactly `@/theory`, the theory module's public API. Tests may also import `vitest` and `fast-check`. `import()` and `import("x").Type` are rejected.
- **Determinism:** the rules `src/theory/` already had (no `Math.random`, inexact Math functions, `**`, `Date`, `performance` or `crypto`) apply to `src/exercises/` too, through one shared `pureModuleRules` function, so the two cannot drift apart.
- **Globals:** a new `tsconfig.pure.json` extends `tsconfig.json` with `lib: ["ES2022"]` and `types: []`, covering the non-test files of `src/theory/` and `src/exercises/`. `pnpm typecheck` runs it after the main check, so any DOM or Node global is a compile error.
- **Coverage:** `vitest.config.mts` measures `src/exercises/` as well as `src/theory/`, with the same 100% thresholds.
- **Verified:** probe files using each banned form (React, `@/audio`, `@/theory/melody`, `../theory/random`, `tone`, `import("tone")`, `import("react").FC`, `Date`, `performance`, `Math.random`, `**`, `crypto`, a non-allowed test import) failed `pnpm lint` with 14 errors, and `window` (so also `window.localStorage`), `setTimeout`, `performance` and `crypto` failed the pure type-check. The allowed imports passed.

## Alternatives considered

- **List browser globals in `no-restricted-globals`:** needs a list kept up to date by hand, or the `globals` package as a new dependency, and still misses anything left off.
- **A test that scans the source for banned names:** brittle, and weaker than the compiler.
- **Put levels and questions in `src/theory/`:** what the brief first said, but levels carry display names and are not music theory.

## Consequences

- Closes the gap decision 0012 left to review: `src/theory/` can no longer use a browser or Node global without failing `pnpm typecheck`.
- Code in `src/exercises/` that needs time or randomness takes it as an argument; the engine (PR 2) receives timestamps inside its events.
- `pnpm typecheck` runs `tsc` twice, a few seconds longer.
- `Date` is part of the JavaScript language, so the type-check allows it; lint still rejects it.
