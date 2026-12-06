# syntax=docker/dockerfile:1
# Pinned by version and by digest, so a rebuild always starts from the same
# base. The digest names a multi-architecture index, so this one line works for
# both amd64 and arm64 builds.
ARG NODE_IMAGE=node:26.13.1-alpine3.24@sha256:6bd9ab43c0ec0190ca7b2d193906cb8b7edf6e7f4afa43ddeccd6452710bffb5

# ---- base: Node plus the pnpm version named in package.json ----
FROM ${NODE_IMAGE} AS base
# Node 25 and later no longer bundle corepack, so install pnpm directly.
# npm blocks the package's install script and warns about it. That is expected:
# the script only swaps pnpm's launcher for a hard link to the native binary
# npm has already installed, so pnpm works the same, just started through Node.
RUN npm install --global pnpm@12.21.0
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app

# ---- deps: install from the manifests only ----
# Copying just these files first means this layer, the slowest one, is reused
# until the dependencies themselves change.
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

# ---- build: compile the app ----
FROM base AS build
ARG NEXT_PUBLIC_SENTRY_DSN=""
ARG SENTRY_ORG=""
ARG SENTRY_PROJECT=""
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Optional BuildKit secret for uploading source maps to Sentry EU during
# CodeBuild deploys without ever storing SENTRY_AUTH_TOKEN in an image layer.
RUN --mount=type=secret,id=sentry_auth_token \
  NEXT_PUBLIC_SENTRY_DSN="${NEXT_PUBLIC_SENTRY_DSN}" \
  SENTRY_ORG="${SENTRY_ORG}" \
  SENTRY_PROJECT="${SENTRY_PROJECT}" \
  SENTRY_AUTH_TOKEN="$(cat /run/secrets/sentry_auth_token 2>/dev/null || true)" \
  pnpm build

# ---- prisma-cli: isolated Prisma 7 CLI for production migrations ----
# Installed separately from devDependencies so the runtime image holds only
# what `prisma migrate deploy` needs (no TypeScript, Vitest or Playwright).
FROM ${NODE_IMAGE} AS prisma-cli
WORKDIR /prisma-cli
RUN npm install --no-save --no-package-lock prisma@7.10.1

# ---- runtime: only what `node server.js` and `prisma migrate deploy` need ----
# Starts again from plain Node: no pnpm, no source, no dev dependencies.
FROM ${NODE_IMAGE} AS runtime
# Upstream node:alpine base layers lag behind Alpine point security patches
# (e.g. zlib, openssl, busybox), so apply Alpine 3.24 package updates here
# while keeping Node and every npm package strictly pinned.
RUN apk upgrade --no-cache
WORKDIR /app
ENV NODE_ENV=production \
  NEXT_TELEMETRY_DISABLED=1 \
  HOSTNAME=0.0.0.0 \
  PORT=3000

# Copied without --chown, so root owns the app files and the server, running as
# the unprivileged node user, cannot modify its own code.
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
# Standalone output leaves out public/ (the piano samples), so copy it too.
COPY --from=build /app/public ./public
# Prisma CLI, schema, migrations and RDS CA bundle for migration-first deploys
# (docs/deploy.md). Keeping prisma.config.mjs inside /app/prisma-cli/ lets ESM
# resolve `prisma/config` from /app/prisma-cli/node_modules without mixing CLI
# packages into the Next.js standalone node_modules.
COPY --from=prisma-cli /prisma-cli/node_modules ./prisma-cli/node_modules
COPY --from=build /app/prisma ./prisma-cli/prisma
COPY --from=build /app/prisma.config.mjs ./prisma-cli/prisma.config.mjs
COPY --from=build /app/deploy/certs/rds-eu-north-1-bundle.pem ./certs/rds-eu-north-1-bundle.pem

# Declared this late on purpose: the commit changes on every build, and only
# the layers after this point are rebuilt when it does.
ARG COMMIT_SHA
RUN if [ -z "$COMMIT_SHA" ]; then \
  echo "COMMIT_SHA build argument is required: docker build --build-arg COMMIT_SHA=$(git rev-parse HEAD) ." >&2; \
  exit 1; \
  fi
ENV COMMIT_SHA=${COMMIT_SHA}

# The official Node image ships this unprivileged user (uid 1000).
USER node
EXPOSE 3000
CMD ["node", "server.js"]
