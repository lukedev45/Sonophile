---
name: aws-eu-north-1
description: >-
  AWS eu-north-1 region policy, Terraform boundaries, out-of-band secrets, and
  ~$25/month budget guardrails for Sonophile. Load before any AWS advice,
  infra/ edit, deploy discussion, or runbook task.
---

# AWS & Infrastructure Guidance (`eu-north-1`)

## Region Policy

- This project's AWS account operates exclusively in **`eu-north-1`** (Stockholm).
- Never propose resources in another Region (except AWS WAF and CloudWatch Logs in `us-east-1` for global resources), Lambda@Edge, CloudFormation StackSets, cross-Region replication, multi-Region KMS keys, or Route 53 geolocation, latency, or failover routing.

## Production Topology & Cost Ceiling

- Single ARM `t4g.micro` EC2 instance (Caddy TLS + Next.js standalone) + private RDS PostgreSQL 18 `db.t4g.micro` (7-day PITR) + SES v2 (`eu-north-1`) behind Cloudflare (`Full (strict)` TLS, WAF).
- Target ongoing spend is **~$25/month** (AWS Budget alarm at $30/month). Reject architectures that add NAT Gateways, ALB/ECS clusters, or Multi-AZ unless explicitly requested.
- Deploys run via AWS CodeConnections -> ARM CodeBuild (`sonophile-deploy`) -> ECR -> SSM `Sonophile-Deploy` (OIDC is blocked by account guardrails, ADR 0009).

## Secrets & State Hygiene

- All Terraform HCL lives in `infra/` (`terraform = 1.17.2`, `hashicorp/aws = 6.74.0`, S3 native lockfile `use_lockfile = true`).
- `/sonophile/prod/*` SSM `SecureString` parameters, RDS master password, and Cloudflare Origin Certificate stay out of git, HCL, and `terraform.tfstate`.

## Agent Boundary

- Agents may write HCL and run credential-free checks:
  `terraform -chdir=infra fmt -check -recursive && terraform -chdir=infra init -backend=false && terraform -chdir=infra validate`
- Never run `terraform apply`, `terraform destroy`, or mutating `aws` CLI commands. Output exact copy-paste `plan`/`apply` or runbook commands for Luke to execute.
