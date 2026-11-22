# 0012. Let `src/theory/` import only its own files

- **Status:** Proposed (supersedes [0003](0003-theory-import-ban-scope.md) once accepted)
- **Date:** 2026-11-19
- **Decided by:** Luke (the rule, in Brief 1.1); the agent (how ESLint enforces it)
- **Phase / brief:** Phase 1, Brief 1.1

## Context

Decision 0003 banned only React, Next.js and Tone.js in `src/theory/`, as Brief 0.1 asked. Brief 1.1 goes further: `src/theory/` has no runtime dependencies and imports nothing from outside itself, enforced by extending that lint rule. It also allows `tonal` as a dev-only cross-check that must never be imported from `src/`.

## Decision

In `eslint.config.mjs`:

- **`src/theory/**`:** `no-restricted-imports` with one regex pattern that allows a specifier only if it is `./` followed by a single path segment other than `.` or `..`. Everything else is rejected: packages, `node:` and bare Node built-ins, the `@/` alias, `../` and `./../` paths. Type-only imports and `export … from` are covered too. `no-restricted-syntax` also rejects `import()` and `import("x").Type`, which are not import declarations, so the first rule does not see them. `require()` was already rejected by `@typescript-eslint/no-require-imports`.
- **`src/theory/**/*.test.ts` and `*.testutil.ts`:** the same, except that `vitest` and `fast-check` are allowed too.
- **`src/**`:** `tonal` and `@tonaljs/*` are rejected everywhere in `src/`. The cross-check lives in `test/crosscheck/`.

Each message says what is allowed instead.

## Alternatives considered

- **Keep 0003's list and add packages to it one by one:** any package not on the list would slip through, and the brief bans all of them.
- **Gitignore-style `group` patterns instead of a regex:** they cannot easily say "anything except a sibling file" without also letting `./../x` through.
- **Allow subfolders (`./sub/file`):** `src/theory/` is flat today. Revisit if it needs folders, with care that `./sub/../../x` stays banned.

## Consequences

- 0003's consequence that Node built-ins have to be caught in review no longer applies: they are imports from outside `src/theory/` and fail lint.
- Browser and Node globals (`window`, `process`, `setTimeout`) are not imports, so lint still does not catch them; that stays a review item.
- Verified: probe files using each banned form failed `pnpm lint` with 18 errors and no false positives on `./` imports (see the Brief 1.1 pull request).
- When accepted, change 0003's status to `Superseded by 0012`.
