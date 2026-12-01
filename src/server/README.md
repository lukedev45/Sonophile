# `src/server/`

Server-only modules for PostgreSQL access, environment parsing, authentication and API handlers.

## Isolation rules

Nothing in `src/theory/`, `src/exercises/`, `src/progress/`, `src/audio/`, or any `"use client"` component may import from `src/server/`. This is enforced in two ways:

1. Every runtime module in `src/server/` imports `"server-only"`, so Next.js fails the build if a Client Component reaches it transitively.
2. `eslint.config.mjs` restricts `@/server/*` imports to `src/server/`, `src/app/**/route.ts`, `src/app/**/page.tsx`, and `src/app/**/layout.tsx` (and blocks `"use client"` files and direct `pg` / `@prisma/*` imports outside `src/server/`). `test/server-isolation.test.ts` tests these rules directly.

## Local database and integration tests

Start PostgreSQL 18 locally with `docker compose up --detach --wait`, set `DATABASE_URL` (see `.env.example`), then run:

- `pnpm db:generate` — regenerate the Prisma 7 client into `src/server/generated/prisma/` (gitignored)
- `pnpm db:deploy` — apply committed migrations from `prisma/migrations/`
- `pnpm test:integration` — apply migrations and run `*.integration.test.ts` against PostgreSQL
