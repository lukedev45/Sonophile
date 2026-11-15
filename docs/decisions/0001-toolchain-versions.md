# 0001. Pin the Phase 0 toolchain, with TypeScript 6 and ESLint 9 instead of the latest

- **Status:** Accepted
- **Date:** 2026-11-15
- **Decided by:** Luke, from versions researched by the agent
- **Phase / brief:** Phase 0, Brief 0.1

## Context

The Phase 0 version policy: use the current Node.js LTS and the latest stable Next.js, pin exact versions, and check the registries instead of relying on memory. Checking on 2026-11-15 showed that the newest TypeScript and ESLint do not work with the lint setup the brief requires:

- `typescript-eslint` 8.72.2 (latest) supports TypeScript `>=4.8.4 <6.1.0`. TypeScript 7.0.2 is the latest release.
- `eslint-config-next` 16.4.6 bundles `eslint-plugin-react`, `eslint-plugin-import` and `eslint-plugin-jsx-a11y`, which declare peer support only up to ESLint 9. ESLint 10.15.0 is the latest release, and `create-next-app` 16.4.6 itself installs `eslint@^9`.

## Decision

Pin, exactly:

| Tool                                | Version                                            |
| ----------------------------------- | -------------------------------------------------- |
| Node.js                             | 26.13.1, the current LTS (`.nvmrc`)                |
| pnpm                                | 12.21.0, through `packageManager`                  |
| Next.js / React                     | 16.4.6 / 19.3.1                                    |
| TypeScript                          | **6.0.3**, the newest `typescript-eslint` supports |
| ESLint / `eslint-config-next`       | **9.39.5** / 16.4.6                                |
| Prettier / `eslint-config-prettier` | 3.10.1 / 10.1.8                                    |
| Vitest (with its `vite` peer)       | 5.1.0 (8.3.8)                                      |
| Tailwind CSS                        | 4.3.5 through `@tailwindcss/postcss`               |

Tailwind is wired through PostCSS as the bundled Next.js 16.4 docs show, not through the `@tailwindcss/turbopack` loader the `create-next-app` template uses.

## Alternatives considered

- **TypeScript 7.0.2:** the TypeScript lint rules would not support it.
- **ESLint 10.15.0:** outside the supported range of the plugins Next.js bundles.

## Consequences

- npm marks ESLint 9.39.5 as "no longer supported". Move to ESLint 10 once `eslint-config-next` supports it, and to TypeScript 7 once `typescript-eslint` does.
- pnpm switches itself to 12.21.0 from `packageManager`, so a different local pnpm still produces the same lockfile.
