---
name: rule-pruner
description: >-
  Periodic audit and A/B ablation workflow to detect contradicting, stale,
  duplicate, or low-value agent rules and skills. Load when running rule
  hygiene or reviewing .agents/ changes.
---

# Rule Pruner & Harness Hygiene

Agents accumulate prose rules over time and waste tokens complying with redundant scaffolding. This skill governs periodic pruning without weakening mechanical safety.

## Running the Audit

1. Execute `.agents/workflows/rule_pruner.py` via `run_workflow` (bounded by `with_budget`).
2. Never edit `AGENTS.md`, `CLAUDE.md`, `.agents/hooks*`, or skills autonomously; emit proposed deletions/merges as a Decision Card to `sonophile-ops` (`inbox/pending/`) or present them to Luke.

## What to Flag for Deletion or Consolidation

1. **Contradictions & Dead References:** Rules that disagree across files (e.g., `CLAUDE.md` vs `AGENTS.md`) or link to missing paths.
2. **Redundant Prose:** Guidance already enforced mechanically by `eslint.config.mjs`, `tsconfig.pure.json`, `vitest.config.mts`, `.github/workflows/ci.yml`, or `.agents/hooks.json`.
3. **Stale Scaffolding:** References to completed build phases, future tenses for shipped modules, or superseded ADRs.
4. **Budget Breaches:** `AGENTS.md` > 80 lines or any `SKILL.md` > 100 lines.

## A/B Ablation Protocol

Before deleting a non-trivial skill or rule whose value is uncertain:

1. Select 2 representative past tasks/PRs that touched that domain.
2. Replay each in two isolated `workspace="branch"` runs with `with_budget`: one with the candidate skill removed, one baseline.
3. Compare test pass rates, lint/typecheck errors, and token spend. If quality holds without the skill, propose deleting it.
