# Sonophile

**Live site:** <https://sonophile.co.uk>

Sonophile is an ear-training web app for musicians. It borrows the habit loop of Duolingo — short 10-question sessions, a structured skill path, daily streaks, XP and weighted weak-spot reviews — but teaches hearing notes and chords **in context relative to a key** rather than isolated interval drills. Every question establishes a tonal centre with a cadence (or modal vamp), plays a melody or chord progression using sampled grand piano audio, and asks for scale degrees (`1`–`7`, `♭3`, `#4`, …) or roman numerals (`I`, `ii`, `IV`, `V`, `vi`).

Guest practice works immediately with no sign-up (saved in browser `localStorage`); signing in with Google or an email sign-in link syncs progress across devices and verifies every answer server-side before awarding XP.

![Sonophile practice path showing Continue card, streak, XP and skill levels](docs/images/practice-path.png)

![Sonophile stats overview showing 8-week accuracy strip and mix-ups](docs/images/stats-overview.png)

## Architecture

One Next.js App Router application, one PostgreSQL 18 database, zero microservices or separate backend services. All production AWS resources in `eu-north-1` are defined in Terraform under [`infra/`](infra/) (with runtime secret values kept out of code and Terraform state in Systems Manager Parameter Store).

```mermaid
flowchart LR
  Browser["Browser (React + Tone.js + Salamander Piano)"] -->|HTTPS| CF["Cloudflare (DNS, Proxy, Full Strict TLS, WAF)"]
  CF -->|"HTTPS (Origin Cert, SG restricted to Cloudflare IPs)"| Caddy["EC2 t4g.micro: Caddy (TLS 443)"]
  Caddy -->|HTTP localhost:3000| App["EC2 t4g.micro: Next.js Standalone (non-root)"]
  App -->|"PostgreSQL TLS (verify-full)"| RDS["Amazon RDS PostgreSQL 18 (private, 7d PITR)"]
  App -->|IMDSv2 hop limit 2| SES["Amazon SES v2 (eu-north-1)"]
  App -->|"awslogs dual-logging (30d)"| CW["CloudWatch Logs & 5 SNS Alarms"]
  Caddy -->|"awslogs dual-logging (30d)"| CW
  Browser -->|"Errors only (zero PII)"| Sentry["Sentry EU (Frankfurt) + /api/health Uptime"]
  App -->|"Errors only (zero PII)"| Sentry
  GH["GitHub Actions (checks + integration + e2e)"] -->|"Webhook on main"| CB["AWS CodeBuild ARM (sonophile-deploy)"]
  CB -->|Push immutable SHA| ECR["Amazon ECR (SCAN_ON_PUSH)"]
  CB -->|"SSM Sonophile-Deploy (migrate then swap)"| App
```

### Question-to-sound and server re-checking pipeline

Every question is derived deterministically from `(levelId, seed)` in pure TypeScript with zero framework, browser or Node dependencies. The exact same modules run in the browser (to render and schedule audio) and on the server (to regenerate the question from its seed and re-check submitted answers before awarding XP).

```mermaid
flowchart LR
  Seed["(levelId, seed)"] --> Theory["src/theory/ (pure integer pitch, key, cadence, melody & voicing)"]
  Theory --> Exercises["src/exercises/ (deterministic makeQuestion + pure engine state machine)"]
  Exercises --> Timeline["Timeline (pitch events & beats)"]
  Timeline --> Audio["src/audio/ (Tone.js + self-hosted Salamander MP3s)"]
  Exercises --> ClientUI["Practice UI (scale-degree / roman-numeral buttons)"]
  ClientUI -->|"POST /api/attempts (levelId, seed, given)"| Recheck["src/server/ (re-runs makeQuestion & recheckAnswers)"]
  Recheck --> Postgres["PostgreSQL 18 (attempts + attempt_items)"]
  Postgres --> Learning["src/learning/ (pure unlocks, XP, streaks, stats & weighted review)"]
```

## Key engineering trade-offs

Every non-trivial decision is recorded in [`docs/decisions/`](docs/decisions/README.md) with context, alternatives considered and consequences:

- **One ARM EC2 instance behind Cloudflare instead of ECS/EKS or Vercel ([ADR 0007](docs/decisions/0007-single-arm-instance-behind-cloudflare.md)):** predictable ~$25/month cost, zero cold starts for PostgreSQL pooling, full control over Caddy TLS and Docker networking, and no SSH port open (Systems Manager Session Manager only).
- **CodeBuild ARM runner instead of GitHub OIDC ([ADR 0009](docs/decisions/0009-codebuild-runner-instead-of-oidc.md)):** the AWS project's managed guardrails block creating IAM OIDC identity providers, so CodeBuild receives `Deploy` jobs over CodeConnections and assumes a scoped role with zero long-lived secrets in GitHub.
- **Pure music theory, exercise and learning modules ([ADR 0012](docs/decisions/0012-theory-imports-only-its-own-files.md), [ADR 0019](docs/decisions/0019-exercises-are-pure-like-theory.md), [ADR 0032](docs/decisions/0032-pure-learning-rules-module.md)):** `src/theory/`, `src/exercises/` and `src/learning/` cannot import React, Next.js, Tone.js, DOM or Node APIs (enforced by ESLint and `tsconfig.pure.json`) and maintain 100% test coverage with property-based tests (`fast-check`), cross-checks against `tonal`, and versioned goldens.
- **Seeded questions and server-side re-checking ([ADR 0018](docs/decisions/0018-questions-from-a-level-and-one-seed.md), [ADR 0027](docs/decisions/0027-server-side-answer-rechecking.md)):** the server never trusts a client's claim that an answer was correct; `POST /api/attempts` regenerates the question from `(levelId, seed, generatorVersion)` and re-marks every item before storing it.
- **Derived learning summary without cache tables ([ADR 0032](docs/decisions/0032-pure-learning-rules-module.md), [ADR 0034](docs/decisions/0034-unified-summary-api-and-server-authority.md)):** XP, streaks, unlocks, stats and weighted reviews are computed on demand from the append-only `attempts` log by the same pure functions on both browser (guests) and server (accounts), eliminating cache-invalidation drift while remaining fast at 10,000+ attempts.
- **Migration-first expand-and-contract deploys ([ADR 0028](docs/decisions/0028-rds-parameter-store-and-migrations.md)):** `Sonophile-Deploy` pulls the new image, writes `/etc/sonophile/app.env` from Parameter Store (`0600`), runs `prisma migrate deploy` in a one-off container from the new image over verified RDS TLS, and swaps the app container only if migrations succeed.
- **Terraform with out-of-band secrets ([ADR 0036](docs/decisions/0036-terraform-foundations-and-state-backend.md)):** all 26+ AWS resources are managed in `infra/` using S3 native locking (`use_lockfile = true`), while `/sonophile/prod/*` `SecureString` values and the RDS master password stay out of HCL and `terraform.tfstate`.
- **Static CSP preserving 58 pre-rendered pages ([ADR 0039](docs/decisions/0039-csp-and-security-headers.md)):** static `Content-Security-Policy` + HSTS + `poweredByHeader: false` in `next.config.ts` keeps `/` and every `/practice/*` route statically pre-rendered while blocking framing, plugin injection and untrusted outbound requests.

## How AI coding agents were used

Sonophile was built with AI coding agents working under explicit human ownership and mechanical guardrails:

- **Human ownership:** Luke Devlin wrote every phase brief, resolved every architecture and product trade-off, authored the music-theory specification test cases (`src/theory/spec-cases.test.ts`), reviewed and merged every pull request, and held exclusive access to AWS credentials, Terraform `plan`/`apply`, DNS and production secrets.
- **Mechanical guardrails ([`AGENTS.md`](AGENTS.md)):**
  - Strict TypeScript (`no any`, no `@ts-ignore`, no non-null `!`) and Zod validation at every external boundary.
  - Pure-module isolation enforced by ESLint and `tsconfig.pure.json`, plus 100% statement/branch/function/line coverage enforced by `pnpm test` across `src/theory/`, `src/exercises/`, `src/learning/` and `src/progress/`.
  - Immutable specification tests and golden snapshots preventing silent generator drift.
  - Full-skill Playwright E2E tests, PostgreSQL 18 integration tests, Docker non-root smoke tests, axe WCAG 2.2 AA accessibility checks and `terraform validate` run on pull requests and before every production deploy.
  - Zero production AWS credentials available to agents (`AGENTS.md` Rule 8).

## Running locally

### Quick preview with Docker only

```sh
docker build --build-arg COMMIT_SHA="$(git rev-parse HEAD)" --tag sonophile .
docker run --rm --publish 3000:3000 sonophile
```

Open <http://localhost:3000> (guest practice works with no database or secrets) and verify <http://localhost:3000/api/health>.

### Full local development (Node 26, pnpm 12, PostgreSQL 18)

1. Install dependencies (Node version pinned in `.nvmrc`, pnpm pinned in `package.json`):

   ```sh
   pnpm install --frozen-lockfile
   ```

2. Start local PostgreSQL 18 and apply Prisma migrations (optional — guest practice, unit tests and `pnpm build` run without a database):

   ```sh
   docker compose up -d
   cp .env.example .env.local
   # Uncomment DATABASE_URL, BETTER_AUTH_SECRET and BETTER_AUTH_URL in .env.local
   pnpm db:deploy
   ```

3. Start the dev server:

   ```sh
   pnpm dev
   ```

### Verification commands

| Check                         | Command                                                                                                                         |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Lint                          | `pnpm lint`                                                                                                                     |
| Format check                  | `pnpm format:check`                                                                                                             |
| Type-check (app + pure build) | `pnpm typecheck`                                                                                                                |
| Unit tests & 100% coverage    | `pnpm test`                                                                                                                     |
| PostgreSQL integration tests  | `pnpm test:integration`                                                                                                         |
| End-to-end & axe checks       | `pnpm exec playwright install chromium && pnpm test:e2e`                                                                        |
| Production build              | `pnpm build`                                                                                                                    |
| Terraform lint & validate     | `terraform -chdir=infra fmt -check -recursive && terraform -chdir=infra init -backend=false && terraform -chdir=infra validate` |

## Documentation

- [`docs/deploy.md`](docs/deploy.md) — Terraform workflow, out-of-band secrets, migration-first deploys, rollback and teardown
- [`docs/runbook.md`](docs/runbook.md) — CloudWatch alarms, Sentry EU verification, CloudWatch Logs dual-logging and RDS Point-In-Time Recovery drill
- [`docs/security.md`](docs/security.md) — Phase 6 security review checklist, audit findings and fix PRs
- [`docs/decisions/README.md`](docs/decisions/README.md) — Full Architecture Decision Record log
- [`infra/README.md`](infra/README.md) — Terraform module layout

## Monthly AWS cost (`eu-north-1`)

Estimated ongoing cost at public `eu-north-1` prices (December 2026, USD; to be cross-checked against Luke's live AWS bill before finalising PR 10):

| Resource                                              | Monthly cost                      |
| ----------------------------------------------------- | --------------------------------- |
| EC2 `t4g.micro` (ARM, on-demand, 730 h)               | $6.28                             |
| Elastic IP (public IPv4)                              | $3.65                             |
| EC2 8 GiB `gp3` root volume                           | $0.67                             |
| RDS PostgreSQL 18 `db.t4g.micro` (Single-AZ, 730 h)   | $11.68                            |
| RDS 20 GiB `gp3` storage + 7-day automated backups    | $2.30 (backups within 20 GiB: $0) |
| CloudWatch Logs (30d), 5 standard alarms, SNS email   | $0.00 (Always Free tier)          |
| Parameter Store, S3 Terraform state, SES, ECR         | under $0.20                       |
| CodeBuild deploys (~$0.02 per deploy)                 | under $1.00                       |
| Sentry EU Developer plan + uptime monitor, Cloudflare | $0.00                             |
| **Total**                                             | **~$25/month (roughly £19–20)**   |

## Attribution and copyright

- **Application source code:** All rights reserved © Luke Devlin.
- **Piano samples:** Salamander Grand Piano by Alexander Holm, licensed under [Creative Commons Attribution 3.0 (CC BY 3.0)](https://creativecommons.org/licenses/by/3.0/) — full licence text in [`public/samples/piano/v1/LICENSE.txt`](public/samples/piano/v1/LICENSE.txt).
