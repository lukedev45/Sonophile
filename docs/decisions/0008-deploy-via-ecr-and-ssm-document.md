# 0008. Deploy through ECR and a locked-down Systems Manager document

- **Status:** Accepted
- **Date:** 2026-11-15
- **Decided by:** Luke, approving the agent's plan for Brief 0.3
- **Phase / brief:** Phase 0, Brief 0.3

## Context

Brief 0.3: images are built in CI, never on the instance; they are stored in ECR; deploys reach the instance through AWS Systems Manager, so there are no SSH keys; a reverse proxy terminates TLS; the deploy credentials are narrowly scoped.

## Decision

- **ECR repository `sonophile`:**
  - immutable tags, so a commit's image can never be replaced
  - a basic vulnerability scan on every push, set at the registry level because the per-repository setting is being deprecated
  - a lifecycle rule keeping the 10 newest images
- **Deploy command:** a custom Systems Manager Command document, `Sonophile-Deploy`, rather than the general `AWS-RunShellScript`. Its only parameter, `ImageTag`, must match `^[0-9a-f]{40}$`. It records the tag, pulls the image, recreates the app container, waits for its health check, then removes images no container uses.
- **On the instance:**
  - Docker Compose (`deploy/compose.yaml`) runs the app and Caddy (`deploy/Caddyfile`).
  - Compose v5.7.1 is downloaded by `deploy/instance-setup.sh` and checked against its SHA-256, because Amazon Linux 2023 does not package it.
  - Docker pulls from ECR through the ECR credential helper using the instance role, so no login token is stored on disk.

## Alternatives considered

- **`AWS-RunShellScript`:** would let anyone holding the deploy credentials run any command as root on the instance.
- **A plain `docker run` script instead of Compose:** no extra binary, but the Compose file is easier to read and only recreates what changed.
- **SSH, or ECS:** excluded by the brief.

## Consequences

- Stolen deploy credentials can only say "deploy commit X", and only to this instance.
- There is no automatic rollback on the instance: an image that fails its health check stays live until it is rolled back. A rollback is a re-run of an earlier Deploy run (done once in Brief 0.3).
- `compose.yaml`, `Caddyfile` and the certificate are not deployed automatically; changing them is a manual step (`docs/deploy.md`).
- Rehearsed locally against Docker 25 (the Amazon Linux 2023 engine) before first use: deploy, redeploy, rollback, a missing tag and an unhealthy image.
