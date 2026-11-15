# 0004. Build a multi-stage, non-root Alpine image pinned by digest

- **Status:** Accepted
- **Date:** 2026-11-15
- **Decided by:** Luke, approving the agent's recommendations
- **Phase / brief:** Phase 0, Brief 0.2

## Context

Brief 0.2 asks for an image that runs the same locally and in production: multi-stage, minimal runtime, non-root, with the commit passed in as a build argument.

## Decision

- **Base:** `node:26.13.1-alpine3.24`, pinned by the digest of its multi-architecture index, so the same line builds for amd64 and arm64.
- **Stages:** install pnpm (Node 25 and later no longer ship corepack), install dependencies from the manifests only so that layer stays cached, build, then a fresh runtime stage containing only `.next/standalone` and `.next/static`. The runtime has no pnpm, no source and no dev dependencies.
- **User:** the process runs as the image's built-in `node` user. The app files stay owned by root, so the server cannot modify its own code.
- **Commit:** `ARG COMMIT_SHA` appears only in the final stage, so a new commit never invalidates the cached install and build layers. The build fails if the argument is missing.
- **pnpm's own install script stays blocked** (npm 12 blocks install scripts by default). The script only swaps pnpm's launcher for a link to the native binary npm already installed, so pnpm works the same without it.

## Alternatives considered

- **`node:26.13.1-trixie-slim`:** Debian with glibc, 86 MB compressed against Alpine's 63 MB. Alpine is what Next.js's official Docker example uses.

## Consequences

- The image is 217 MB uncompressed and 73 MB compressed; the app accounts for about 38 MB of that.
- The server shuts down on SIGTERM in about 120 ms, so no init process is needed.
- The pinned base does not pick up security patches by itself; bump the tag and digest deliberately.
