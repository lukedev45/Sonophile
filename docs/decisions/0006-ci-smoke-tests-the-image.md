# 0006. Build and smoke-test the image in CI on every pull request

- **Status:** Accepted
- **Date:** 2026-11-15
- **Decided by:** Luke
- **Phase / brief:** Phase 0, Brief 0.2

## Context

Brief 0.2 only requires CI to build the image on pull requests, without pushing it. The acceptance criteria for the image (health reports the commit, home page served, not running as root) would otherwise be checked by hand once and never again.

## Decision

A `docker` job in `ci.yml`, on pull requests only, builds the image without pushing it, starts it, and checks:

- `/api/health` reports the pull request's commit
- the home page is served
- `whoami` in the container is not `root`

Branch protection should require both `ci` and `docker`.

## Alternatives considered

- **Build only, as the brief's minimum:** cheaper by about 10 seconds, but leaves the acceptance criteria untested after the first PR.

## Consequences

- The image's acceptance criteria are re-checked on every pull request.
- The deploy workflow has its own copy of the smoke test, run before an image is pushed. It reaches the app from inside the container, because on CodeBuild a published port is not reachable on the job's `localhost` (PR #4; see 0009). The CI copy uses a published port, which works on GitHub's runners. The two must check the same things.
