# AGENTS.md

Instructions for AI coding agents working in this repo. Read this before every task. The human owner is Luke; he writes the briefs, reviews every pull request and makes all architecture and product decisions.

If your tool reads `CLAUDE.md` instead of this file, keep a `CLAUDE.md` containing the single line `@AGENTS.md`.

## What this project is

Sonophile (sonophile.co.uk) is an ear-training web app for musicians. It uses Duolingo-style structure (short lessons, a path, streaks) but teaches hearing notes relative to a key, through melodic dictation by scale degree and chord progressions by function. Isolated interval drills are optional extras, not the core.

The full plan, phases and decision log live in the build plan. Work only on the current phase.

**Current phase: 6.**

## Stack

- TypeScript in strict mode, end to end
- Next.js (App Router) and React
- Tailwind CSS
- Tone.js over the Web Audio API, sampled piano
- PostgreSQL with Prisma (from Phase 4)
- Zod for validation at every boundary
- Vitest for unit tests, Playwright for end-to-end tests
- GitHub Actions for CI/CD
- Docker, using Next.js standalone output
- AWS (EC2, ECR, later RDS) behind Cloudflare DNS and proxy
- Terraform (from Phase 6)

Do not add Kubernetes, microservices, a separate backend service, or a state-management library. One app, one database.

## Commands

Package manager: pnpm.

| Task | Command |
| --- | --- |
| Install | `pnpm install` |
| Dev server | `pnpm dev` |
| Lint | `pnpm lint` |
| Format check | `pnpm format:check` |
| Type-check | `pnpm typecheck` |
| Unit tests | `pnpm test` |
| Integration tests | `pnpm test:integration` |
| End-to-end tests | `pnpm test:e2e` |
| Generate Prisma client | `pnpm db:generate` |
| Create migration | `pnpm db:migrate` |
| Apply migrations | `pnpm db:deploy` |
| Build | `pnpm build` |

Before saying a task is finished, run lint, type-check, tests and build, and report the actual results. If something fails and you cannot fix it, say so; do not describe failing work as done.

## Layout

```
src/app/         Next.js routes and pages
src/theory/      Music theory: pure TypeScript only
src/audio/       Tone.js playback
src/exercises/   Exercise engine and exercise types
src/learning/    Pure learning rules: unlocks, XP, streaks, stats and review selection
src/progress/    Guest progress storage and shared progress calculations
src/server/      Server-only database, auth and API logic
src/lib/         Shared utilities
```

`src/theory/` must not import React, Next.js, Tone.js, or any browser or Node API. It runs unchanged on client and server and is tested exhaustively.

`src/server/` may only be imported by route handlers (`route.ts`) and Server Components (`page.tsx`, `layout.tsx`). Client components and pure modules must never import it (enforced by `server-only` and ESLint).

## Code conventions

- No `any`, no `@ts-ignore`, no non-null `!` assertions. If one is truly unavoidable, add a comment saying why.
- Named exports. One concept per file.
- Unit tests sit beside the code as `*.test.ts`.
- Parse external input (requests, storage, environment variables) with Zod; never trust its shape.
- Prefer plain functions and data over classes.
- Comments explain why, not what.

## Domain rules

These hold across the codebase. Do not work around them.

- **Scale degrees, not note names.** Exercises ask what a note is relative to the key (1 to 7), after the key has been established by a cadence or drone.
- **Every question is a sequence.** A question is a key, a list of items played and a list of answers. A single-note question is a sequence of length one.
- **Generators are seeded and deterministic.** The same seed and settings always give the same question, so the server can regenerate and re-check it.
- **The server re-checks answers** before awarding XP. Never trust a client's claim that an answer was correct.
- **Playback takes the instrument as a parameter.** Only piano exists for now; nothing outside `src/audio/` may assume piano.
- **Music-theory test cases written by Luke are the specification.** Never edit or delete them to make code pass. If one looks wrong, stop and ask.
- **Database migrations must work with the app version already running.** Deploys run `prisma migrate deploy` before replacing the app container, so every schema change follows expand-and-contract (add columns or tables in one deploy; remove old ones only in a later deploy).

## Music conventions

- Scientific pitch notation: C4 is middle C (MIDI 60). The octave number changes at C, so B#3 sounds the same as C4, and Cb4 the same as B3. Equal temperament, A4 = 440 Hz.
- Text notation in code and tests: an uppercase letter, then `#` sharp, `b` flat, `##` (or `x`) double sharp, `bb` double flat, then the octave for a pitch: `F#4`, `Bbb3`. A pitch class has no octave: `Eb`.
- Intervals are quality then number: `P5`, `M3`, `m6`, `A4`, `d5`, `M9`. A leading `-` means descending: `-M2`.
- Keys are tonic then mode, in lower case: `F# major`, `D dorian`, `G# harmonic minor`. `minor` means natural minor.
- Scale degrees and chord numerals are named relative to the major scale on the same tonic: in A minor, C is `b3` and the triad on it is `bIII`. Numeral case shows quality; `°` (or `o`) marks diminished and `+` augmented.
- Spelling is never guessed from a sound. Pitches carry their letter, and transposition keeps it: C# up a major third is E#, not F.
- Pitch arithmetic is integer only (letters, accidentals, semitones). Frequencies exist only in `src/audio/`.

## Rules for agents

1. Work from the brief. If it is ambiguous or seems wrong, ask before writing code. For anything non-trivial, propose a plan first and wait for approval.
2. Stay in scope. Change only what the brief asks for. Note unrelated problems in the pull request description; do not fix them in passing.
3. One branch and one pull request per brief. Never commit or push to `main`. Branch protection is not enforced on this private repo (free plan), so this rule is the only thing stopping a direct push. Do not push to `main` even if the credentials allow it, and do not merge pull requests yourself.
4. Write tests with the code, derived from the brief's acceptance criteria.
5. Never weaken a check to get a pass: no skipped or deleted tests, no disabled lint rules, no loosened TypeScript settings. Flag the problem instead.
6. Before adding a dependency, state what it is for and why existing code or the platform cannot do it. Confirm the package exists and is maintained. Pin exact versions.
7. Never read, print, write or commit secrets. No credentials in code, config, tests, logs or commit messages. Use `.env.example` with placeholder values to document required variables.
8. You have no production access. Do not run `terraform apply`, deploy, or any AWS command that changes resources. Produce the change and the `terraform plan` output for Luke to review and run.
9. Do not edit this file, CI workflows, branch protection or security settings unless the brief asks for it.
10. Explain your work. Luke must be able to defend every line in an interview, so write clear code and answer questions about it fully.

## Pull request format

- **What:** one or two sentences on the change
- **Why:** the brief it implements
- **How to verify:** exact commands and the results you got
- **Not done / open questions:** anything left out, uncertain, or noticed in passing
- **New dependencies:** each one with its justification, or "none"
