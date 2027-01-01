# AGENTS.md

Instructions for AI coding agents working in this repo. Luke Devlin owns direction, approves plans and pull requests, and holds sole production and AWS access. Keep `CLAUDE.md` containing only `@AGENTS.md`.

## What this project is

Sonophile (`sonophile.co.uk`) is a live ear-training web app for musicians. It uses Duolingo-style structure to teach relative pitch via melodic dictation by scale degree and chord progressions by function.

## Stack & layout

Next.js App Router, React, Tailwind CSS, Tone.js (sampled piano), PostgreSQL 18 + Prisma, Zod, Vitest, Playwright, Docker standalone, and AWS `eu-north-1` (EC2 + RDS behind Cloudflare, Terraform in `infra/`). No Kubernetes, microservices, separate backend, or state-management library.

- `src/app/` — Next.js routes, API handlers, and UI
- `src/theory/` — pure TypeScript music theory (no framework, browser, or Node APIs)
- `src/exercises/` — pure deterministic question generators and session state machine
- `src/learning/` — pure unlocks, XP, streaks, stats, and weighted review selection
- `src/progress/` — guest storage (`localStorage`) and shared progress calculations
- `src/audio/` — Tone.js playback (the only module that knows piano exists)
- `src/server/` — server-only DB, Better Auth, and API logic (route handlers & Server Components only)
- `src/lib/` — shared utilities

## Non-negotiable invariants

1. **Relative pitch & determinism:** Exercises ask for scale degrees or Roman numerals relative to an established key; every question is a seeded deterministic sequence; the server re-checks every answer before awarding XP.
2. **Instrument abstraction:** Playback takes `instrument` as a parameter; nothing outside `src/audio/` assumes piano or imports Tone.js.
3. **Spec immutability:** Never edit or delete Luke's music-theory spec (`src/theory/spec-cases.test.ts`).
4. **Expand-and-contract migrations:** Deploys run `prisma migrate deploy` before swapping the app container; schema changes must keep the running app working.
5. **Strict TypeScript:** No `any`, `@ts-ignore`, or `!`; named exports; Zod at external boundaries; plain functions over classes; unit tests beside code (`*.test.ts`).
6. **Safety & process:** Never commit/push to `main`, weaken checks, touch secrets, or run mutating AWS/Terraform commands (mechanically guarded by `.agents/hooks.json`). Propose plans before non-trivial work; justify and pin exact versions before adding any dependency.
7. **Evidence & interview defensibility:** Non-trivial PRs require a Walkthrough Evidence Pack (`.agents/skills/evidence-pack/SKILL.md`) with an interview-defense brief so Luke can defend every line.
8. **Rule cap:** Keep `AGENTS.md` <= 80 lines; never modify `AGENTS.md`, `CLAUDE.md`, `.github/workflows/*`, or `.agents/hooks*` without Luke's approval.

## Commands (`pnpm`)

| Task | Command |
| --- | --- |
| Install / Dev / Build | `pnpm install` · `pnpm dev` · `pnpm build` |
| Lint / Format / Types | `pnpm lint` · `pnpm format:check` · `pnpm typecheck` |
| Tests | `pnpm test` · `pnpm test:integration` · `pnpm test:e2e` |
| Database | `pnpm db:generate` · `pnpm db:migrate` · `pnpm db:deploy` |
| Evidence | `pnpm evidence:domain` · `pnpm evidence:visual` |

Before claiming a task is finished, run `lint`, `format:check`, `typecheck`, `test`, and `build` and report actual results.

## On-demand skills (`.agents/skills/`)

- `music-theory` — pitch/interval/numeral notation, spelling, goldens, domain proof
- `aws-eu-north-1` — `eu-north-1` policy, Terraform/SSM boundaries, ~$25/mo cost cap
- `evidence-pack` — Walkthrough Evidence Pack & PR format
- `chief-of-staff` — private `sonophile-ops` Decision Card, board, and lock contract
- `rule-pruner` — contradiction audit, line budgets, and A/B ablation
