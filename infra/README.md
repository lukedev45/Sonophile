# Sonophile AWS infrastructure (`infra/`)

Terraform root module describing Sonophile's production AWS resources in `eu-north-1`.

## Tooling and backend

- **Terraform:** `= 1.17.2`
- **AWS provider:** `hashicorp/aws = 6.74.0` (locked in `.terraform.lock.hcl` for `linux_amd64` and `linux_arm64`)
- **State backend:** S3 in `eu-north-1` with native lockfiles (`use_lockfile = true`), versioning, SSE-S3 encryption, public access blocked, and TLS-only bucket policy.
- **Secrets:** `/sonophile/prod/*` Parameter Store values are managed out-of-band via AWS CLI so plaintext secret values never appear in code, plans or Terraform state.

## Usage (run locally by Luke)

Create the state bucket once using the commands in [`docs/deploy.md`](../docs/deploy.md), copy `backend.hcl.example` to `backend.hcl` with your 12-digit AWS account ID, then run:

```sh
terraform -chdir=infra init -backend-config=backend.hcl
terraform -chdir=infra plan
```

CI runs `terraform fmt -check -recursive` and `terraform validate` without AWS credentials. Only Luke runs `terraform plan` and `terraform apply` against AWS.
