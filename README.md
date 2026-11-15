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
