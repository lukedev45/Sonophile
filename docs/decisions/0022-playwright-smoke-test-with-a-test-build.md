# 0022. Smoke-test a guest session with Playwright against a test build

- **Status:** Proposed
- **Date:** 2026-11-26
- **Decided by:** Luke, approving the agent's Phase 2 plan
- **Phase / brief:** Phase 2, PR 7 (Playwright smoke test in CI)

## Context

Phase 2 is done when the Playwright smoke test of a full guest session passes in CI. The brief asks for a test mode, honoured only in test builds, that fixes the session seed and stubs audio, so the test can compute the right answers by calling `makeQuestion` itself. The test opens `/`, starts practising, picks level 1, answers 10 questions with some deliberately wrong, checks the summary, reloads and finds the attempts in storage. It runs on every pull request and a failure should block merging. `@playwright/test` is approved; the only CI change allowed is the new job.

## Decision

- **Test mode is a build-time flag:** `NEXT_PUBLIC_SONOPHILE_TEST_MODE=1`, read once in `src/app/test-mode.ts` and parsed with Zod (`"1"` or unset; anything else fails the build). Next.js writes the value into the code at build time, so a production build cannot be switched into test mode later. The Docker image and the deploy workflow never set it.
- **What test mode changes:**
  - Every session uses `TEST_SESSION_SEED`.
  - The practice layout's player is `createFakePlayer(instrument, { finishesItself: true })`, which plays nothing and ends each sound just after it starts.
  - The root layout shows a yellow "Test build" banner, so a test build is never mistaken for the real site, and the test can check it is running against one.
- **The test builds and serves its own app:** `pnpm test:e2e` runs `playwright test`. Its web server step builds with the flag, then runs `scripts/start-standalone.sh`, which serves the standalone output as the Dockerfile does: `next start` does not support `output: "standalone"`. A running server is never reused, because it might not be a test build.
- **One test, at a phone's size:** `e2e/guest-session.spec.ts` uses Chromium with the Pixel 7 profile, because the site is built for phones first. It works out the questions with `questionSeeds` and `makeQuestion`, answers questions 3 and 7 wrong, and checks:
  - the summary (8 of 10, 80%, and each mix-up with its count)
  - after a reload, that the stored progress passes `guestProgressSchema` and matches each question
- **No retries:** the test is deterministic, and a retry would hide a flaky failure.
- **CI:** a new `e2e` job, run on pull requests like `docker`. It installs Chromium with its system libraries, runs `pnpm test:e2e`, and on failure uploads the HTML report and trace (`actions/upload-artifact`, pinned by commit SHA). The existing jobs are unchanged.
- **Versions:** `@playwright/test` 1.65.1, out 13 days, pinned exactly. `actions/upload-artifact` v7.0.2, out seven weeks.

## Alternatives considered

- **Stub audio from the test (intercepting Tone.js or the sample requests):** brittle. It would also leave the random seed in place, so the test could not know the questions.
- **A runtime switch, such as a query string or a cookie:** anyone could turn on test mode on the live site.
- **`next start`:** prints that it does not work with standalone output. Serving the standalone server tests what the Docker image runs.
- **A separate build directory for the test build:** this needs `next.config.ts` to read an environment variable for `distDir`. The banner makes a leftover test build in `.next/` obvious instead.
- **WebKit or Firefox as well:** slower CI for a smoke test. The iPhone is checked by hand (PR 5).

## Consequences

- **Merging isn't blocked:** a failing `e2e` job shows red on the pull request, but GitHub still allows the merge, because branch protection is not available on this free private repository (see `AGENTS.md`). The job's name is `e2e`, if protection is turned on later.
- **Local runs replace `.next/`** with a test build. Each machine needs `pnpm exec playwright install chromium` once.
- **Changing the questions:** if the level 1 settings or the question generator change, this test still passes, because it works out its expectations with the same functions as the page. Changes to the questions a seed gives are caught by the question goldens, not here.
- **The deploy workflow doesn't run it:** the deploy workflow re-runs every check itself (decision 0010), but not this one. Adding it there is a separate change for Luke to decide.
