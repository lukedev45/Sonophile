# 0005. Report the build's commit from `/api/health`, validated with Zod

- **Status:** Accepted
- **Date:** 2026-11-15
- **Decided by:** Luke, approving the agent's recommendations; `Cache-Control` added by the agent and noted in PR #2
- **Phase / brief:** Phase 0, Brief 0.2

## Context

Brief 0.2: `GET /api/health` returns `{ "status": "ok", "commit": "<git sha>" }`, with the commit coming from a build argument, so a deploy can be verified from outside. AGENTS.md requires environment variables to be parsed with Zod, and this is the first one the app reads.

## Decision

- `src/lib/commit-sha.ts` parses `COMMIT_SHA` with Zod (adds `zod` 4.6.7). Only a full 40-character lowercase SHA is accepted, so the deploy check can compare strings exactly.
- **Unset** (for example under `pnpm dev`): the commit is reported as `"unknown"`.
- **Set but malformed:** the endpoint returns `500 {"status":"error"}` and logs the reason, so a misconfigured deploy fails loudly instead of looking healthy.
- The route is evaluated on every request and reads the commit from the running container.
- Responses carry `Cache-Control: no-store`, so no cache in front of the site (in particular Cloudflare's) can answer the deploy check with an old commit.

## Alternatives considered

- **A plain regular expression without Zod:** no new dependency, but breaks the AGENTS.md convention.
- **Accept short SHAs:** two formats for the deploy check to compare.
- **Reject a malformed value at build time:** a second copy of the format rule, in shell.

## Consequences

- The deploy workflow polls `https://sonophile.co.uk/api/health` until it reports the exact commit it deployed.
- The Systems Manager deploy document uses the same `^[0-9a-f]{40}$` rule; a test checks the two agree.
