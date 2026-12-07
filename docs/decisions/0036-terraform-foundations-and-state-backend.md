# 0036. Manage AWS infrastructure in `infra/` with pinned Terraform, S3 native locking and out-of-state secrets

- **Status:** Accepted
- **Date:** 2026-12-04
- **Decided by:** Luke, approving the Phase 6 plan
- **Phase / brief:** Phase 6, PR 1 (Terraform foundations)

## Context

By the end of Phase 5, every AWS resource in `eu-north-1` was created by hand from `docs/deploy.md`. Phase 6 brings all AWS infrastructure under version-controlled Terraform, imported without recreating any live resource, while keeping secrets out of git and state and adding almost nothing to the monthly AWS bill.

Checking release dates on 2026-12-04 (per Decision 0014's settled-release policy):

- Terraform `1.17.3` was released 2 days ago (2026-12-02); **`1.17.2`** has been out since 2026-11-11 (23 days).
- `hashicorp/aws` `6.75.0` was released 1 day ago (2026-12-03); **`6.74.0`** has been out since 2026-11-23 (11 days).
- `hashicorp/setup-terraform` **`v4.0.1`** (`dfe3c3f87815947d99a8997f908cb6525fc44e9e`) has been out since 2026-05-12.

## Decision

1. **Single production root module under `infra/`:**
   - Split by responsibility (`versions.tf`, `variables.tf`, plus `iam.tf`, `compute.tf`, `deploy.tf`, `budget.tf`, `database.tf`, `monitoring.tf` added across PRs 2, 3 and 5).
   - `var.aws_region` validates `== "eu-north-1"` so the project's single-Region guardrail is enforced in HCL.
2. **Exact version pins and committed lockfile:**
   - Pin Terraform `= 1.17.2` and `hashicorp/aws = 6.74.0`.
   - Commit `infra/.terraform.lock.hcl` with checksums for both `linux_amd64` (GitHub Actions `ubuntu-24.04` and x86_64 workstations) and `linux_arm64`.
3. **S3 remote state with native lockfile (`use_lockfile = true`):**
   - One bootstrap S3 bucket (`sonophile-tfstate-<ACCOUNT_ID>-eu-north-1`) created once by hand by Luke in `eu-north-1` with versioning, SSE-S3 (`AES256`) encryption, all four public-access blocks enabled, and a bucket policy denying non-HTTPS requests.
   - Use Terraform's native S3 lockfile (`use_lockfile = true`) rather than a DynamoDB lock table, which HashiCorp has deprecated.
   - Supply the bucket name via a gitignored partial backend config (`infra/backend.hcl`, documented by `infra/backend.hcl.example`) so the AWS account ID is not hardcoded in the repository.
4. **Secrets stay out of Terraform code and state:**
   - `/sonophile/prod/*` Parameter Store values remain managed out-of-band via AWS CLI (`docs/deploy.md`); Terraform manages only the IAM read boundary (`ssm-prod-params`). Importing existing `aws_ssm_parameter` resources reads decrypted secret values via `ssm:GetParameter` into `terraform.tfstate`, so omitting them guarantees zero secret values ever appear in code, plans or state.
   - Personal alert emails are supplied via gitignored `infra/terraform.tfvars` (documented by `infra/terraform.tfvars.example`).
5. **AWS-only Terraform scope and credential-free CI:**
   - Cloudflare DNS, Origin Certificate and edge settings stay documented and manual so no Cloudflare API token has to be stored.
   - A `terraform` job in `.github/workflows/ci.yml` runs `terraform -chdir=infra fmt -check -recursive`, `init -backend=false` and `validate` with zero AWS credentials. Luke runs `terraform plan` and `terraform apply` locally.

## Alternatives considered

- **DynamoDB table for state locking:** Deprecated by Terraform in favour of S3 native conditional writes (`use_lockfile = true`) and adds another resource to bootstrap and import.
- **Importing `aws_ssm_parameter` with placeholder values and `ignore_changes`:** Still pulls real decrypted secrets into `terraform.tfstate` during import/refresh and risks overwriting a rotated secret if a resource is recreated.
- **Hardcoding the S3 state bucket name in `infra/versions.tf`:** Exposes the AWS account ID in a repository that becomes public in PR 10.
- **Running `terraform plan` in GitHub Actions:** Requires giving CI broad read/plan AWS credentials across the whole project; running `plan` and `apply` locally keeps production credentials strictly with Luke (`AGENTS.md` rule 8).

## Consequences

- **Good:** Reproducible, checksum-verified Terraform toolchain; zero DynamoDB table; zero AWS credentials in CI; zero secret values in git or state; $0/month state storage cost at this size.
- **Costs / trade-offs:** Luke creates the bootstrap bucket and `infra/backend.hcl` once on each machine where he runs Terraform; Parameter Store secret names are documented rather than drifted-checked by Terraform.
- **Follow-up:** PR 2 imports compute, ECR, IAM, CodeBuild, SSM deploy document and budget; PR 3 imports RDS, `sonophile-db` SG, subnet group, `sonophile-pg18` parameter group and `sonophile.co.uk` SES identity.
