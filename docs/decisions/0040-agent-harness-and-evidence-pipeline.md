# 0040. Slim agent constitution, progressive skills, mechanical hooks and evidence pipeline

- **Status:** Accepted
- **Date:** 2027-01-01
- **Decided by:** Luke, approving the post-Phase-6 agent harness and evidence pipeline plan
- **Phase / brief:** Post-Phase 6, Agent Harness & Evidence Pipeline

## Context

After Phase 6 shipped live to `sonophile.co.uk`, Sonophile's agent instructions showed early signs of rule bloat and contradiction:

- `AGENTS.md` (119 lines) mixed non-negotiable rules with verbose domain notation, stale build-phase references, and guidance already enforced mechanically by `eslint.config.mjs`, `tsconfig.pure.json`, `vitest.config.mts`, and CI.
- `CLAUDE.md` contradicted `AGENTS.md`'s single-line `@AGENTS.md` rule and referenced a non-existent `.claude/skills/aws-project-guidance/SKILL.md`.
- Every session paid full context overhead for specialized rules, had no mechanical `PreToolUse` safety guards, and reviewed PRs via text diff summaries instead of structured visual, build, and domain evidence.

## Decision

1. **Thin constitutional `AGENTS.md` + single-line `CLAUDE.md`:** Slim `AGENTS.md` to <= 80 lines covering project mission, directory layout, non-negotiable invariants, commands, and a skill index. Restore `CLAUDE.md` to `@AGENTS.md`.
2. **Progressive-disclosure skills (`.agents/skills/`):** Move specialized rules into five concise, on-demand skills (`music-theory`, `aws-eu-north-1`, `evidence-pack`, `chief-of-staff`, `rule-pruner`), each capped at <= 100 lines.
3. **Mechanical safety hooks (`.agents/hooks.json`):** Enforce `PreToolUse` guards in stdlib Python (`guard_edits.py`, `guard_commands.py`) that `force_ask` on protected governance/spec files (`AGENTS.md`, `CLAUDE.md`, `.github/workflows/*`, `.agents/hooks*`, `src/theory/spec-cases.test.ts`) and hard-`deny` commits/pushes to `main`, `--no-verify`, mutating Terraform commands, and mutating or secret-decrypting AWS CLI commands.
4. **Public harness vs. private `sonophile-ops` split:** Keep the public repository clean of personal triage notes, telemetry, and Decision Inbox state; store coordinator memory, `inbox/`, `board/messages.jsonl`, and `board/locks/` in a separate private `sonophile-ops` GitHub repository.
5. **Evidence-first delivery pipeline (`scripts/evidence/`, `.agents/workflows/`):** Add deterministic domain-proof (`pnpm evidence:domain`) and Playwright visual/accessibility matrix (`pnpm evidence:visual`) collectors, Zod-validated Walkthrough Evidence Pack & Decision Card schemas, and `with_budget`-bounded `run_workflow` scripts (`deliver.py`, `rule_pruner.py`) with mandatory independent verification, honest unverified-gap reporting, and interview-defense Q&As.

## Alternatives considered

- **Leaving `AGENTS.md` monolithic and adding more prose rules:** increases token waste and rule-compliance overhead without preventing accidental edits to protected files or `main`.
- **Bypassing pull requests (trunk-based direct push to `main`):** rejected because pushing to `main` triggers `.github/workflows/deploy.yml` directly to production. Pull requests and `Main Ruleset` remain the merge/deploy gate while Walkthrough Evidence Packs replace raw line-by-line diff reading.
- **Storing coordinator inbox state inside `Sonophile`:** rejected because the repository is public (`docs/security.md`).

## Consequences

- Agents load specialized rules only when needed, reducing baseline prompt bloat while keeping `eu-north-1` and music-theory invariants discoverable in Antigravity.
- Hard safety boundaries are enforced mechanically rather than by prose reminders alone.
- Every non-trivial PR produces reproducible visual, accessibility, build, and musical evidence alongside interview-ready trade-off notes.
- Periodic pruning via `rule_pruner.py` keeps rules and skills from drifting or contradicting one another over time.
