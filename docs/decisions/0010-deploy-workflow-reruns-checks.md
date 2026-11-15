# 0010. Make the deploy workflow re-run every check itself

- **Status:** Accepted
- **Date:** 2026-11-15
- **Decided by:** Luke (in the updated brief); implementation by the agent
- **Phase / brief:** Phase 0, Brief 0.3

## Context

The repository is private on GitHub's free plan, where branch protection rules are accepted but not enforced. A direct push to `main` is therefore possible, and nothing proves that a commit on `main` was reviewed or passed CI.

## Decision

- `deploy.yml` runs on every push to `main`. Its first job, `checks`, repeats the full CI checks: frozen install, lint, format check, type-check, tests and build. The `deploy` job depends on it and is skipped if it fails.
- Only one deploy runs at a time, and a running deploy is never cancelled.
- If the image for a commit already exists in ECR (tags are immutable), a re-run skips the build and deploys that image. So re-running an earlier Deploy run is the rollback.

## Alternatives considered

- **Trigger deploys from the CI workflow's result (`workflow_run`):** the brief requires the deploy workflow to run its own checks.
- **Share the steps with `ci.yml` through a reusable workflow:** this would change the check names that branch protection requires.

## Consequences

- The check steps exist twice, in `ci.yml` and `deploy.yml`, and must be kept in step.
- Verified: a deliberate type error pushed straight to `main` (`eb5e028`) failed at `pnpm typecheck`, the deploy was skipped, and the site kept serving the previous commit. Rolling back and forward by re-running Deploy runs also worked.
