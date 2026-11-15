# 0002. Stop `next dev` from writing into AGENTS.md

- **Status:** Accepted
- **Date:** 2026-11-15
- **Decided by:** the agent within Brief 0.1, reviewed by Luke in PR #1
- **Phase / brief:** Phase 0, Brief 0.1

## Context

In Next.js 16.4, `next dev` creates or updates a managed block in `AGENTS.md` whenever it detects an AI coding agent (the `agentRules` option, on by default). AGENTS.md rule 9 says agents must not edit that file; letting the dev server edit it on their behalf would break the same rule.

Prettier would also reformat `AGENTS.md` (padding its command table) and `CLAUDE.md` (one blank line).

## Decision

- `agentRules: false` in `next.config.ts`.
- `AGENTS.md` and `CLAUDE.md` are listed in `.prettierignore`, so the format check never edits or fails on them.

## Alternatives considered

- **Leave `agentRules` on and keep reverting the block:** Next.js re-adds it on every `next dev`, so the working tree would never stay clean.
- **Let Prettier format both files:** an agent would be the one changing Luke's files.

## Consequences

- Agents do not get Next.js's pointer to its bundled docs automatically; they read `node_modules/next/dist/docs/` themselves when needed.
- Luke's own edits to `AGENTS.md` and `CLAUDE.md` are not format-checked.
