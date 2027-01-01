---
name: evidence-pack
description: >-
  Walkthrough Evidence Pack workflow, verification scripts, and PR template for
  Sonophile. Load before finishing non-trivial work, opening a PR, or running
  evidence generation.
---

# Walkthrough Evidence Pack & PR Standard

Review evidence, not raw line diffs alone. Every non-trivial change ships with a Walkthrough Evidence Pack (`.evidence/latest/walkthrough.md` or conversation artifact) validated against `scripts/evidence/schema.ts`.

## Generating Evidence

1. Run `.agents/workflows/deliver.py` via `run_workflow` (recommended), or run the underlying commands directly:
   - Required checks: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm build`.
   - Domain proof (when touching `src/theory/` or `src/exercises/`): `pnpm evidence:domain`.
   - Visual & WCAG 2.2 AA matrix (when touching UI/CSS/routes): `pnpm evidence:visual`.
2. Use an **independent verifier** (fresh context, not the builder) to audit the diff against the brief, check `parseNextBuildMetrics` (preserving the 58 pre-rendered static routes from ADR 0039), and list honest gaps.

## Required Walkthrough Sections

1. **Executive Summary & Architecture Delta** — 2–3 sentences + Mermaid diagram of touched module boundaries.
2. **Mechanical Proof Ledger** — exact commands run, pass/fail status, pure-module coverage (100%), and pre-rendered route count.
3. **Visual & Accessibility Matrix** — `Pixel 7` + `Desktop` × `Light` + `Dark` screenshots and `axe` WCAG 2.2 AA counts (`0` serious/critical).
4. **Domain / Musical Proof** — seed sample outputs, key distribution, range, and leap/streak metrics (when applicable).
5. **What Could Not Be Verified** _(mandatory)_ — e.g., real iPhone Safari `AudioContext`, live Google OAuth, real RDS `verify-full` TLS, Sentry EU event delivery.
6. **High-Risk Diff Pointers** — exact `file#Lx-Ly` links only for security, auth, SQL/migrations, CSP, or `infra/` hunks.
7. **Defend This in an Interview** _(mandatory)_ — 3–5 concise Q&As covering trade-offs and rejected alternatives.
8. **New Dependencies** — exact version + justification for each, or `"none"`.

## PR Description Format

Use: **What** · **Why** · **Evidence Pack & Verification** (summary + exact command results) · **Not Verified / Open Questions** · **New Dependencies**.
