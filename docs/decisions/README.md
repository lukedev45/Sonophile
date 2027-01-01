# Decision log

Decisions about Sonophile's architecture, tooling and infrastructure, one file per decision. Each record says what was decided, why, who decided it, what else was considered, and what follows from it, so that any part of the project can be explained and defended later.

Records are never deleted or rewritten. When a decision changes, add a new record and mark the old one `Superseded by NNNN`.

## Adding a record

1. Copy `template.md` to `NNNN-short-title.md`, using the next number.
2. Fill it in. Status is `Proposed` until Luke accepts it, then `Accepted`.
3. Add a row to the index below.

## Index

| #                                                        | Decision                                                                                     | Phase  | Status             |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------ | ------------------ |
| [0001](0001-toolchain-versions.md)                       | Pin the Phase 0 toolchain, with TypeScript 6 and ESLint 9 instead of the latest              | 0      | Accepted           |
| [0002](0002-next-dev-must-not-edit-agents-md.md)         | Stop `next dev` from writing into AGENTS.md                                                  | 0      | Accepted           |
| [0003](0003-theory-import-ban-scope.md)                  | Limit the `src/theory/` lint ban to React, Next.js and Tone.js                               | 0      | Superseded by 0012 |
| [0004](0004-container-image.md)                          | Build a multi-stage, non-root Alpine image pinned by digest                                  | 0      | Accepted           |
| [0005](0005-commit-sha-and-health-endpoint.md)           | Report the build's commit from `/api/health`, validated with Zod                             | 0      | Accepted           |
| [0006](0006-ci-smoke-tests-the-image.md)                 | Build and smoke-test the image in CI on every pull request                                   | 0      | Accepted           |
| [0007](0007-single-arm-instance-behind-cloudflare.md)    | Host on one ARM EC2 instance in eu-north-1 behind Cloudflare                                 | 0      | Accepted           |
| [0008](0008-deploy-via-ecr-and-ssm-document.md)          | Deploy through ECR and a locked-down Systems Manager document                                | 0      | Accepted           |
| [0009](0009-codebuild-runner-instead-of-oidc.md)         | Run the deploy job on a CodeBuild runner because OIDC is blocked                             | 0      | Accepted           |
| [0010](0010-deploy-workflow-reruns-checks.md)            | Make the deploy workflow re-run every check itself                                           | 0      | Accepted           |
| [0012](0012-theory-imports-only-its-own-files.md)        | Let `src/theory/` import only its own files                                                  | 1      | Accepted           |
| [0013](0013-coverage-enforced-by-pnpm-test.md)           | Enforce 100% coverage of `src/theory/` through `pnpm test`                                   | 1      | Accepted           |
| [0014](0014-phase-1-test-dependencies.md)                | Pin settled releases of the Phase 1 test dependencies                                        | 1      | Accepted           |
| [0015](0015-tone-js-version-and-loading.md)              | Use Tone.js 15.1.22, loaded only on the first tap                                            | 1      | Accepted           |
| [0016](0016-piano-samples.md)                            | Self-host 17 Salamander piano samples as immutable, versioned MP3s                           | 1      | Accepted           |
| [0017](0017-seeded-melody-generator.md)                  | Generate melodies with sfc32 and a feasibility table, locked by versioned goldens            | 1      | Accepted           |
| [0018](0018-questions-from-a-level-and-one-seed.md)      | Make each question from a level id and one seed, versioned as a whole                        | 2      | Accepted           |
| [0019](0019-exercises-are-pure-like-theory.md)           | Hold `src/exercises/` to `src/theory/`'s rules, with no DOM or Node types                    | 2      | Accepted           |
| [0020](0020-exercise-engine-state-machine.md)            | Run a session as a pure state machine that returns effects for the UI                        | 2      | Accepted           |
| [0021](0021-guest-progress-in-one-versioned-key.md)      | Store guest progress under one versioned key, read only through Zod                          | 2      | Accepted           |
| [0022](0022-playwright-smoke-test-with-a-test-build.md)  | Smoke-test a guest session with Playwright against a test build                              | 2      | Accepted           |
| [0023](0023-seeded-progression-generator.md)             | Generate progressions with a feasibility table and even draws, locked by goldens             | 3      | Accepted           |
| [0024](0024-guest-storage-version-2.md)                  | Bump guest storage to version 2 with a discriminated attempt union and migration             | 3      | Accepted           |
| [0025](0025-modal-vamps-and-key-pools.md)                | Establish four diatonic modes with three-chord vamps and minimal-accidental pools            | 3      | Accepted           |
| [0026](0026-postgresql-18-and-prisma-7.md)               | Use PostgreSQL 18 and Prisma 7 with `@prisma/adapter-pg` in `src/server/`                    | 4      | Accepted           |
| [0027](0027-server-side-answer-rechecking.md)            | Re-check submitted answers by regenerating questions in `src/exercises/`                     | 4      | Accepted           |
| [0028](0028-rds-parameter-store-and-migrations.md)       | Run PostgreSQL 18 on RDS with Parameter Store secrets and migration-first deploys            | 4      | Accepted           |
| [0029](0029-better-auth-accounts-and-privacy.md)         | Use Better Auth with Google, SES magic links, `CF-Connecting-IP` limits and zero avatars     | 4      | Accepted           |
| [0030](0030-attempts-api-and-progress.md)                | Add idempotent `POST /api/attempts`, `GET /api/progress` and pure shared progress            | 4      | Accepted           |
| [0031](0031-client-outbox-and-guest-import.md)           | Add local-first client outbox and opt-in guest import (storage version 3)                    | 4      | Accepted           |
| [0032](0032-pure-learning-rules-module.md)               | Derive Phase 5 learning rules in a pure `src/learning/` module without cache tables          | 5      | Accepted           |
| [0033](0033-timezone-session-kind-and-storage-v4.md)     | Add boundary `Intl` local dates, guest storage v4 and additive time-zone/goal schema         | 5      | Accepted           |
| [0034](0034-unified-summary-api-and-server-authority.md) | Compute account summaries on demand via `GET /api/me/summary` with server authority          | 5      | Accepted           |
| [0035](0035-weighted-review-sessions.md)                 | Weighted review sessions with per-question vocabularies and server selection                 | 5      | Accepted           |
| [0036](0036-terraform-foundations-and-state-backend.md)  | Manage AWS infrastructure in `infra/` with pinned Terraform, S3 locking and no-state secrets | 6      | Accepted           |
| [0037](0037-deploy-gates-integration-and-e2e.md)         | Gate every deploy on integration tests, full-skill E2E and axe WCAG 2.2 AA checks            | 6      | Accepted           |
| [0038](0038-monitoring-sentry-cloudwatch-alarms.md)      | Add Sentry EU (zero PII), CloudWatch Logs dual-logging and five SNS alarms                   | 6      | Accepted           |
| [0039](0039-csp-and-security-headers.md)                 | Add static CSP, HSTS, `poweredByHeader: false` and Dependabot while keeping static pages     | 6      | Accepted           |
| [0040](0040-agent-harness-and-evidence-pipeline.md)      | Slim `AGENTS.md`, progressive skills, mechanical hooks, private ops split & evidence packs   | Ops    | Accepted           |
| [0041](0041-second-instrument-electric-piano.md)         | Add self-hosted jRhodes3d (CC BY 4.0) electric piano and practice-level instrument picker    | Post-6 | Accepted           |
