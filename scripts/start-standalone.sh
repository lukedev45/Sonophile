#!/usr/bin/env bash
# Starts the built app the way the Docker image runs it (see Dockerfile), for
# the end-to-end test. With output: "standalone", Next.js leaves the browser
# assets (.next/static) and public/ out of .next/standalone, and `next start`
# does not support this output, so copy them in and run its server.js.
# Run `pnpm build` first. PORT and HOSTNAME choose where it listens.
set -euo pipefail

cd "$(dirname "$0")/.."
cp -R .next/static .next/standalone/.next/
cp -R public .next/standalone/
exec node .next/standalone/server.js
