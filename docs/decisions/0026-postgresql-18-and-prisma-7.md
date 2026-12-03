# 0026. Use PostgreSQL 18 and Prisma 7 with `@prisma/adapter-pg` in an isolated `src/server/` layer

- **Status:** Accepted
- **Date:** 2026-12-01
- **Decided by:** Luke, approving the Phase 4 implementation plan
- **Phase / brief:** Phase 4, PR 1 (database foundations)

## Context

Phase 4 introduces persistent user progress backed by PostgreSQL: locally in Docker, in GitHub Actions CI, and on Amazon RDS in production (`eu-north-1`). We need:

1. Local and CI databases to match production's PostgreSQL major version so SQL types, indexes and constraints behave identically everywhere.
2. A typed database layer in strict TypeScript that fits Next.js 16 standalone output, keeps server-only code out of client bundles and pure modules, and lets builds, `/api/health` and the `docker` smoke test pass when no `DATABASE_URL` is set.
3. Forward-only, committed SQL migrations that can run inside a lean production container before the app container is replaced.

## Decision

1. **PostgreSQL 18 everywhere:** Local development (`compose.yaml`) and CI (`integration` job in `.github/workflows/ci.yml`) both run `postgres:18.7-alpine3.24` pinned by its multi-architecture OCI digest (`sha256:0115267ab5a509022df9319c77be365cef335adb71556c75f60f5360ee247e71`), matching Amazon RDS for PostgreSQL 18 in `eu-north-1`. Local data is stored in a named volume mounted at `/var/lib/postgresql` (PostgreSQL 18's declared volume path), bound to `127.0.0.1:5432` only.
2. **Prisma 7 (`7.10.1`) with `@prisma/adapter-pg` (`7.10.1`) and `pg` (`8.23.1`):**
   - `prisma/schema.prisma` uses Prisma 7's `prisma-client` generator outputting to the gitignored path `src/server/generated/prisma/`, and omits `url` from the `datasource` block.
   - `prisma.config.mjs` (plain ESM JavaScript) supplies the schema path, migrations directory and `process.env.DATABASE_URL ?? ""`, so `prisma generate` succeeds during builds without `DATABASE_URL` and `prisma migrate deploy` can run in production without TypeScript installed.
   - `@prisma/engines` is explicitly allowed in `pnpm-workspace.yaml` so its `postinstall` downloads the migration `schema-engine` binary; `prisma`'s own `preinstall` script stays disabled.
3. **One lazy database client per process (`src/server/db.ts`):**
   - `getDb()` parses `DATABASE_URL` (and optional `DATABASE_SSL_CA_PATH` for strict TLS verification) via Zod on first call and caches a single `{ prisma, pool }` handle on `globalThis`.
   - `pg.Pool` is capped at `max: 5` connections for a single `t4g.micro` app container talking to a `db.t4g.micro` RDS instance.
   - Lazy initialisation guarantees static Next.js builds, `/api/health` and the `docker` CI smoke test work with no `DATABASE_URL` set.
4. **Data model for PR 1:**
   - Two tables (`attempts` and `attempt_items`) shaped like guest storage version 2, with composite PK `(attempt_id, position)`, `ON DELETE CASCADE` from `attempt_items` to `attempts`, indexes on `(user_id, answered_at)` and `(user_id, level_id)`, and explicit SQL `CHECK` constraints in the migration for counts, seed range, exercise kind and source.
   - No `skills`, `lessons`, `user_progress` or `user_stats` tables: levels stay in versioned TypeScript (`src/exercises/levels.ts`, ADR 0018), and progress is computed from `attempts` by a pure function.
   - Better Auth's tables (`user`, `session`, `account`, `verification`) and the `attempts.user_id -> user(id) ON DELETE CASCADE` foreign key are added in PR 4 once `better-auth` is installed, avoiding guessing Better Auth's CLI schema in advance.
5. **Two-layer server isolation:**
   - Every runtime module in `src/server/` imports `server-only` (`0.0.1`), making Next.js fail the build if a Client Component transitively imports it.
   - `eslint.config.mjs` restricts `@/server/*` imports to `src/server/`, `src/app/**/route.ts`, `src/app/**/page.tsx` and `src/app/**/layout.tsx`, forbids `"use client"` files from importing `@/server/*`, and confines `pg` / `@prisma/*` / `@aws-sdk/*` to `src/server/`. `test/server-isolation.test.ts` tests these lint boundaries directly.
6. **Backward-compatible migrations rule:** Added to `AGENTS.md`: every migration must work with the app version currently running in production (expand now, contract in a later deploy).

## Alternatives considered

- **Prisma 8 release candidate (`8.0.0-rc.*`):** Still pre-release with breaking modular package changes (`@prisma/orm-postgres`). Pinning stable Prisma `7.10.1` avoids RC churn while keeping the Prisma 7 driver-adapter architecture specified in the brief.
- **Drizzle or raw `pg` SQL:** The build plan and Phase 4 brief specify Prisma 7 (and Better Auth ships a first-class Prisma adapter). Raw `pg` would require writing custom migration tracking and row mapping for every model.
- **`prisma.config.ts` instead of `prisma.config.mjs`:** Works locally where TypeScript is installed, but adds TypeScript/transpilation friction when running `prisma migrate deploy` inside the lean production Docker runtime. Plain ESM `.mjs` is natively supported by Prisma 7 CLI and Node 26.
- **Creating `user` in PR 1 before installing Better Auth:** Would risk schema drift against Better Auth's CLI-generated columns in PR 4. Deferring the `user` table and `attempts.user_id` FK to PR 4 is safe because nothing writes to `attempts` in production until PR 5.

## Consequences

- **Good:** Local, CI and RDS all run PostgreSQL 18; `pnpm test` stays fast and DB-free while `pnpm test:integration` tests real migrations, cascades and SQL `CHECK` constraints; builds and Docker smoke tests never fail for lack of `DATABASE_URL`; client bundles and pure modules cannot accidentally pull in database code.
- **Costs / trade-offs:** `pnpm-workspace.yaml` permits `@prisma/engines`'s postinstall script so `prisma migrate` has its `schema-engine` binary. `prisma generate` runs at the start of `lint`, `typecheck`, `test`, `test:integration` and `build` (~50 ms) so generated types never go missing in fresh checkouts or `deploy.yml`.
- **Follow-up:** PR 3 packages the `prisma` CLI and RDS CA bundle into the Docker runtime image and runs `prisma migrate deploy` in `Sonophile-Deploy` before replacing the app container. PR 4 adds Better Auth's tables and the `attempts.user_id -> user(id) ON DELETE CASCADE` foreign key.
