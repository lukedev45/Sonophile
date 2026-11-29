# 0003. Limit the `src/theory/` lint ban to React, Next.js and Tone.js

- **Status:** Superseded by [0012](0012-theory-imports-only-its-own-files.md)
- **Date:** 2026-11-15
- **Decided by:** Luke
- **Phase / brief:** Phase 0, Brief 0.1

## Context

`src/theory/` must stay pure TypeScript so that it runs unchanged on client and server. Brief 0.1 asks for a lint rule that fails if anything there imports React, Next.js or Tone.js. AGENTS.md goes further and also bans browser and Node APIs in that folder.

## Decision

`no-restricted-imports` in `eslint.config.mjs`, applied to `src/theory/**`, rejects:

- `react`, `react-dom`, `next` and `tone`
- any subpath of those (`react/*`, `react-dom/*`, `next/*`, `tone/*`) and `@next/*`

Type-only imports are rejected too. Node built-ins and browser globals are not covered by the rule.

## Alternatives considered

- **Also ban Node built-in modules (`node:*` and friends):** proposed by the agent; Luke chose to keep the rule exactly as the brief specifies.

## Consequences

- Use of Node or browser APIs in `src/theory/` has to be caught in code review.
- Demonstrated in PR #1: adding `import React from "react"` to a file in `src/theory/` makes `pnpm lint` fail.
