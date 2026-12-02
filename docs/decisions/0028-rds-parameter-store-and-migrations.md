# 0028. Run PostgreSQL 18 on RDS with Parameter Store secrets, migration-first deploys and IMDSv2 hop limit 2 for SES

- **Status:** Proposed
- **Date:** 2026-12-02
- **Decided by:** Luke, approving the Phase 4 plan and selecting Option B for SES authentication
- **Phase / brief:** Phase 4, PR 3 (production database and secrets)

## Context

Phase 4 moves Sonophile from a stateless static/guest app to holding user accounts and practice history in PostgreSQL and sending sign-in links through Amazon SES in the selected Region (`eu-north-1`). We need:

1. A managed production database with automated backups, encryption at rest, private network access and strict TLS certificate verification.
2. Secret delivery at deploy time without committing credentials to Git, GitHub, Docker images or EC2 user data.
3. A deploy sequence that runs `prisma migrate deploy` before replacing the running app container, stopping safely if a migration fails.
4. A secure way for the app container to call `ses:SendEmail` in `eu-north-1` under the project's managed IAM guardrails.

## Decision

1. **Amazon RDS for PostgreSQL 18 (`sonophile-db`):**
   - `db.t4g.micro` (ARM Graviton2), Single-AZ, 20 GiB `gp3`, encrypted at rest, `--no-publicly-accessible`, 7-day automated backups, deletion protection ON, automatic minor version upgrades ON, custom parameter group `sonophile-pg18` with `rds.force_ssl = 1`.
   - Security group `sonophile-db` allows inbound TCP `5432` **only** from `sonophile-web`.
   - Master user `sonophile_admin` is kept for Luke's manual admin use only; the app uses a separate `sonophile_app` role owning database `sonophile` and schema `public` (no `rds_superuser` privileges).
   - AWS's official `eu-north-1` RDS CA bundle (`deploy/certs/rds-eu-north-1-bundle.pem`) is shipped inside the Docker runtime image at `/app/certs/rds-eu-north-1-bundle.pem`. Both `pg.Pool` (`DATABASE_SSL_CA_PATH`, stripping query-string SSL flags so `pg` cannot overwrite `config.ssl`) and Prisma's `schema-engine` (`SSL_CERT_FILE=/app/certs/rds-eu-north-1-bundle.pem` plus `?sslmode=verify-full`) enforce full CA chain and hostname verification.
2. **Secrets in SSM Parameter Store under `/sonophile/prod/`:**
   - Standard `SecureString` parameters (`$0/month`) hold `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `SES_FROM_ADDRESS`.
   - Inline IAM policy `ssm-prod-params` (`deploy/iam/instance-ssm-params-policy.json`) restricts `sonophile-instance` to `ssm:GetParametersByPath` on `/sonophile/prod` and `/sonophile/prod/*`, plus `kms:Decrypt` scoped to `kms:ViaService = ssm.eu-north-1.amazonaws.com`.
3. **Migration-first deploys in `Sonophile-Deploy`:**
   - `Dockerfile` adds an isolated `prisma-cli` stage installing only `prisma@7.10.1` and copies `/app/prisma-cli` (`node_modules`, `prisma/`, `prisma.config.mjs`) into the non-root runtime image.
   - `Sonophile-Deploy` pulls the new image, fetches `/sonophile/prod/*` into a `0600` temp file `/etc/sonophile/app.env.new` (with an `EXIT` cleanup trap), checks `DATABASE_URL` is present, runs `prisma migrate deploy` in a one-off container from the **new** image with `--env-from-file /etc/sonophile/app.env.new`, and only after migrations succeed atomically moves `/etc/sonophile/app.env.new` to `/etc/sonophile/app.env`, updates `IMAGE_TAG` in `/opt/sonophile/.env`, and runs `docker compose up --detach --wait`.
   - A failed pull, SSM fetch or migration aborts via `set -eu` with the currently running app container and env file untouched.
4. **SES authentication via EC2 instance role with IMDSv2 hop limit 2 (Option B, modifying Decision 0007):**
   - Attach inline policy `ses-send-email` (`deploy/iam/instance-ses-send-policy.json`) to `sonophile-instance`, allowing only `ses:SendEmail` on `arn:aws:ses:eu-north-1:<ACCOUNT_ID>:identity/sonophile.co.uk` with condition `ses:FromAddress` matching `*@sonophile.co.uk`.
   - Raise the EC2 instance's IMDSv2 `http-put-response-hop-limit` from `1` to `2` so `@aws-sdk/client-sesv2` inside the Docker app container obtains short-lived role credentials automatically with zero static AWS keys.
   - This deliberately relaxes Decision 0007's `hop-limit = 1` container isolation. Because the container already receives `/sonophile/prod/*` via `/etc/sonophile/app.env`, the only additional permission reachable from inside the container via IMDSv2 is read-only ECR pull (`ecr-pull`) and SSM host-agent permissions on `sonophile-instance`.
5. **Client IP via `CF-Connecting-IP`:**
   - `deploy/Caddyfile` forwards Cloudflare's `CF-Connecting-IP` header unchanged to `app:3000`. The app trusts `CF-Connecting-IP` only because `sonophile-web` restricts inbound TCP `443` exclusively to Cloudflare's published IP ranges (Decision 0007).
6. **Budget updated from $20 to $30/month** to cover ~$14/month added by RDS (`db.t4g.micro` + 20 GiB `gp3`).

## Alternatives considered

- **PostgreSQL in a Docker container on the existing `t4g.micro` EC2:** Costs $0 extra, but shares 1 GiB RAM with Next.js + Caddy and makes backups, point-in-time recovery and Postgres upgrades Luke's manual responsibility.
- **AWS Secrets Manager instead of Parameter Store:** Costs $0.40 per secret per month (~$2.40/month for 6 parameters) for rotation features we do not need in Phase 4. Standard Parameter Store `SecureString` is free and encrypted with KMS.
- **Option A for SES (keep IMDSv2 hop limit 1 + static SES credentials in Parameter Store):** Preserves strict container-IMDS isolation from Decision 0007, but introduces long-lived static AWS keys that must be rotated and may be restricted by managed project guardrails. Option B eliminates static AWS keys entirely.
- **Declaring Cloudflare IP ranges in `Caddyfile` `trusted_proxies` instead of reading `CF-Connecting-IP`:** Requires manually updating and redeploying `Caddyfile` whenever Cloudflare updates its IP ranges, duplicating the security group rules already maintained on `sonophile-web`.

## Consequences

- **Good:** Managed encrypted PostgreSQL 18 with 7-day PITR backups; strict TLS verification end-to-end; zero static AWS keys anywhere; failed migrations never take down the running app; deploy smoke tests still succeed without `DATABASE_URL`.
- **Costs / trade-offs:** Monthly AWS cost rises from ~$10.70 to ~$24.70 (~£19–20), shortening $100 free-plan credit runway to ~4 months; relaxing IMDSv2 hop limit to 2 expands what a compromised app container could query from IMDS (mitigated by keeping the instance role minimal and running the app as unprivileged `USER node`); Docker image grows modestly to include the isolated Prisma 7 CLI (`schema-engine`).
- **Follow-up:** Luke runs the commands in `docs/deploy.md` by hand after PR 3 merges and verifies `/api/health` after the first migration-enabled deploy before merging PR 4. Phase 6 imports all of these resources into Terraform.
