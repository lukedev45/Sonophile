---
name: chief-of-staff
description: >-
  Contract for coordinating standing outcomes, Decision Cards, the shared
  message board, and local resource locks against the private sonophile-ops
  repository. Load when acting as Chief of Staff or emitting Decision Cards.
---

# Chief of Staff & `sonophile-ops` Contract

## Public vs. Private Split

- Keep the public `Sonophile` repo free of personal notes, user telemetry, and inbox state.
- All coordinator state lives in Luke's private `sonophile-ops` GitHub repo (`SONOPHILE_OPS_DIR`, default `../sonophile-ops`).

## `sonophile-ops` Layout

- `inbox/pending/<id>.json` — Decision Cards awaiting Luke (validated by `decisionCardSchema` in `scripts/evidence/schema.ts`).
- `inbox/archive/<id>.json` — Decided cards with Luke's choice (`approve`, `reject`, `snooze`, `modify`) for preference memory.
- `board/messages.jsonl` — Inter-outcome coordination log (JSON lines); keeps agent chatter off Luke's screen.
- `board/locks/` — Advisory lockfiles (`postgres-5432.lock`, `docker-build.lock`) to prevent local collisions.
- `outcomes/` — Per-outcome state and cadence tracking (e.g., RDS PITR drill dates from `docs/runbook.md`).

## Conflict Priority Hierarchy

Resolve or flag inter-outcome conflicts in strict order (escalate same-tier ties to Luke):

1. **Security, zero-PII privacy, `eu-north-1`, and ~$25/month budget**
2. **Musical correctness** (`spec-cases.test.ts`, goldens, 100% pure coverage)
3. **Accessibility & performance** (WCAG 2.2 AA `0` blocking violations, static pre-rendered routes)
4. **Developer velocity & UI polish**

## Parallel Work & Resource Locks

- Use isolated `branch` or `share` workspaces for concurrent coding/E2E runs so `.next/` builds never collide.
- Acquire `$SONOPHILE_OPS_DIR/board/locks/postgres-5432.lock` before running `pnpm test:integration` or `pnpm test:e2e`.
- Surface at most one batched Decision Card per outcome cycle unless an urgent production/security issue triggers immediately.
