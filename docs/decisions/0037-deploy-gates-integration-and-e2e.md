# 0037. Gate every deploy on integration tests, full-skill E2E and axe checks

- **Status:** Accepted
- **Date:** 2026-12-05
- **Decided by:** Luke, approving the Phase 6 plan
- **Phase / brief:** Phase 6, PR 4 (Full-skill E2E, axe checks and deploy gates)

## Context

Decision 0010 requires `.github/workflows/deploy.yml` to re-run checks itself before deploying, because branch protection is not enforced on the free private repository. However, when Playwright E2E tests were added in Phase 2 (decision 0022) and PostgreSQL integration tests were added in Phase 4 (decision 0026), neither job was added to `deploy.yml`. In addition, the E2E suite covered only 3 of the 7 skills (`melody-major`, `melody-minor`, `harmony-major`), leaving the four modal skills (`melody-dorian`, `melody-mixolydian`, `melody-lydian`, `melody-phrygian`), weighted review sessions and automated accessibility checks uncovered before deploy.

## Decision

- **Cover every skill and review mode end to end:** add `e2e/modal-dictation.spec.ts` (full 10-question sessions for `melody-dorian-1`, `melody-mixolydian-1`, `melody-lydian-1` and `melody-phrygian-1`, exercising characteristic altered degrees on screen and canonical ASCII storage) and `e2e/review-session.spec.ts` (locked 50-item gate plus a full 10-question weighted review session).
- **Automate WCAG 2.2 AA checks in E2E:** add `@axe-core/playwright` (`4.14.1`, pinned exactly, released 2026-11-24) and `e2e/accessibility.spec.ts`, asserting zero `serious` or `critical` violations (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`) across every page and exercise phase (new and returning `/`, guest and signed-in `/practice`, locked level gate, melody Start/Question/Feedback/Summary, harmony Question, locked and unlocked review, empty and populated `/stats`, `/sign-in`, `/account`, `/privacy` and `/lab`).
- **Gate deploys on `integration` and `e2e`:** add `integration` and `e2e` jobs to `.github/workflows/deploy.yml` (kept in sync with `.github/workflows/ci.yml`, pinned to the same PostgreSQL 18 digest and action SHAs) running in parallel with `checks`, and update `deploy` to `needs: [checks, integration, e2e]`. This updates the final consequence of decision 0022.

## Alternatives considered

- **Wait for branch protection after going public instead of adding `integration` and `e2e` to `deploy.yml`:** leaves a gap if a hotfix or manual dispatch runs on `main`, and contradicts decision 0010's principle that `deploy.yml` verifies what it ships.
- **Run `integration` and `e2e` sequentially inside `checks`:** slower wall-clock time on every deploy; parallel GitHub-hosted jobs keep deploy latency close to the existing `checks` job.
- **Fail axe on `moderate` and `minor` rules immediately in PR 4:** would block PR 4 on non-critical cosmetic findings before the dedicated Phase 6 accessibility pass (PR 7). Failing on `serious` and `critical` catches real barriers immediately.

## Consequences

- Every push to `main` now passes unit tests, Prisma/PostgreSQL integration tests, full-skill + review Playwright flows and axe WCAG 2.2 AA checks before the CodeBuild `deploy` job starts.
- `@axe-core/playwright` is a dev-only dependency; zero bytes are added to the production bundle.
- `ci.yml` and `deploy.yml` must continue keeping their `integration` and `e2e` job steps in sync whenever database or Playwright setup changes.
