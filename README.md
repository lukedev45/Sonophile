# Sonophile

## Run with Docker

The image installs dependencies and builds the app itself, so only Docker is needed. From the repository root:

```sh
docker build --build-arg COMMIT_SHA="$(git rev-parse HEAD)" --tag sonophile .
docker run --rm --publish 3000:3000 sonophile
```

Then open http://localhost:3000, or check which commit is running:

```sh
curl http://localhost:3000/api/health
# {"status":"ok","commit":"<the full SHA you built from>"}
```

`COMMIT_SHA` is required: the build fails without it. It must be the full 40-character SHA, or `/api/health` returns `500`. It records `HEAD` only: the image is built from your working tree as it is, uncommitted changes included.

## End-to-end test

`pnpm test:e2e` plays a whole guest session in Chromium with Playwright, at a phone's screen size. It first makes a test build of the app (the same questions every time, no sound, and a yellow "Test build" banner) and serves it as the Docker image does. That build replaces whatever is in `.next/`, so build again before using `.next/` for anything else.

Playwright needs its own Chromium, once per machine:

```sh
pnpm exec playwright install chromium
```

CI runs the same test on every pull request (the `e2e` job), and uploads Playwright's report and trace when it fails.
