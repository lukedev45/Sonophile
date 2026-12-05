# 0038. Production observability with Sentry EU, CloudWatch Logs dual-logging and SNS alarms

- **Status:** Proposed
- **Date:** 2026-12-05
- **Decided by:** Luke, approving the Phase 6 plan
- **Phase / brief:** Phase 6, PR 5 (Monitoring, logging and alarms)

## Context

Phase 6 requires client and server error reporting (EU data region, errors only, zero PII, source maps uploaded without shipping `.map` files), persistent container logs outside the EC2 instance with 30-day retention while keeping `docker logs` working, an external uptime check on `/api/health`, and five CloudWatch alarms notifying Luke by email (including automatic EC2 hardware recovery).

## Decision

- **Error reporting (`@sentry/nextjs@11.16.0`, exact pin, released 2026-11-20):**
  - Pin DSNs to Sentry's EU data region (`*.ingest.de.sentry.io`) via Zod validation in `src/lib/sentry-scrub.ts`; leaving the DSN unset disables Sentry cleanly in local dev, tests and CI.
  - Configure Sentry v11 `dataCollection` with every PII category disabled (`userInfo: false`, `cookies: false`, `httpHeaders: false`, `httpBodies: []`, `urlQueryParams: false`), `tracesSampleRate: 0`, no Session Replay (tree-shaken via `bundleSizeOptimizations`) and a unit-tested `beforeSend` scrubber (`scrubSentryEvent`) that strips `user`, cookies, auth/IP headers, request bodies/query strings and email-like strings.
  - Upload source maps during `docker build` on CodeBuild using BuildKit `--mount=type=secret,id=sentry_auth_token` (with `deleteSourcemapsAfterUpload: true`), reading `/sonophile/deploy/SENTRY_AUTH_TOKEN` from Parameter Store via `sonophile-codebuild-deploy` (Option A: zero secrets stored in GitHub, matching decision 0009, and never readable by `sonophile-instance`).
- **Container logs (`awslogs` + Docker dual-logging):**
  - Create `/sonophile/app` and `/sonophile/caddy` CloudWatch Log Groups in `infra/monitoring.tf` with 30-day retention, granted to `sonophile-instance` via a scoped `cloudwatch-logs` inline policy (write streams/events on those two log groups only).
  - Configure `deploy/compose.yaml` with `driver: awslogs` (`mode: non-blocking`, `max-buffer-size: 4m`) and omit `cache-disabled` so Docker Engine 25's built-in dual-logging cache keeps `docker logs` working on EC2.
- **Alarms and budget:**
  - Create SNS topic `sonophile-alarms` (email subscription to `var.alert_email`) and the exact five CloudWatch alarms (`sonophile-ec2-status-check-system` with `ec2:recover`, `sonophile-ec2-cpu-credits-low`, `sonophile-rds-cpu-high`, `sonophile-rds-free-storage-low`, `sonophile-rds-connections-high`).
  - Raise `My Monthly Cost Budget` in `infra/budget.tf` from `$20.0` to `$30.0` (matching current EC2 + RDS ~$24.70/month spend; alarms/SNS/CloudWatch logs fit within AWS Always Free tier).
- **Uptime check:** use Sentry Developer plan's included uptime monitor on `https://sonophile.co.uk/api/health` ($0/month).

## Alternatives considered

- **Storing `SENTRY_AUTH_TOKEN` as a GitHub Actions secret:** simpler IAM, but puts a long-lived secret in GitHub instead of Parameter Store; keeping all deploy secrets in AWS Parameter Store stays consistent with decision 0009.
- **Shipping a CloudWatch Agent or Fluent Bit sidecar:** adds memory pressure to the 1 GiB `t4g.micro` instance; Docker's built-in `awslogs` driver with dual-logging requires zero extra containers.
- **Route 53 health checks or CloudWatch Synthetics canaries:** paid services ($0.50+/check or $0.0012/run); Sentry's included uptime monitor costs $0/month.

## Consequences

- Client and server unhandled errors are reported to Sentry EU with readable TypeScript stack traces and zero PII, and `.map` files are deleted before the runtime Docker stage copies `.next/static`.
- Container logs survive EC2 restarts/replacement for 30 days in `eu-north-1`, while `docker logs` continues working locally on the instance.
- Luke confirms the SNS subscription email once after `terraform apply`, creates the Sentry EU project + `/sonophile/deploy/SENTRY_AUTH_TOKEN`, updates `/opt/sonophile/compose.yaml` on EC2, and verifies one alarm email, one scrubbed Sentry event and CloudWatch Logs ingestion after 1 week.
