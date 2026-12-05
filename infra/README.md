# Sonophile AWS infrastructure (`infra/`)

Terraform root module describing Sonophile's production AWS resources in `eu-north-1`.

## Layout

- `versions.tf` — exact pins (`terraform = 1.17.2`, `hashicorp/aws = 6.74.0`) and S3 backend (`use_lockfile = true`)
- `variables.tf`, `data.tf`, `outputs.tf` — inputs (`aws_region` validated to `eu-north-1`, `alert_email`), AWS lookups and non-secret outputs
- `compute.tf` — `sonophile-web` security group (Cloudflare IPv4 ranges only), `t4g.micro` EC2 instance, Elastic IP and association
- `deploy.tf` — ECR repository, lifecycle policy, registry scan config, `Sonophile-Deploy` SSM document, CodeConnections `sonophile-github`, CodeBuild `sonophile-deploy` project and webhook, `/aws/codebuild/sonophile-deploy` log group
- `iam.tf` — `sonophile-instance` and `sonophile-codebuild-deploy` IAM roles, profile and least-privilege policies
- `database.tf` — `sonophile-db` security group, DB subnet group, `sonophile-pg18` parameter group, RDS PostgreSQL 18 instance (`sonophile-db`) and `sonophile.co.uk` SES v2 domain identity
- `budget.tf` — `My Monthly Cost Budget` ($30/month)
- `monitoring.tf` — `/sonophile/app` and `/sonophile/caddy` CloudWatch log groups (30-day retention), `sonophile-alarms` SNS topic/email subscription and 5 CloudWatch alarms
- `imports.tf` — declarative `import` blocks for the 26 imported resources

## Secrets

`/sonophile/prod/*` Parameter Store values and the RDS master password stay out-of-band (never in HCL or Terraform state); Terraform manages only the IAM read boundary (`ssm-prod-params`). Personal alert emails live in gitignored `infra/terraform.tfvars`.

## Usage (run locally by Luke)

See [`docs/deploy.md`](../docs/deploy.md) for state-bucket setup, `backend.hcl` / `terraform.tfvars` creation, `plan`, `apply` and teardown.

```sh
terraform -chdir=infra init -backend-config=backend.hcl
terraform -chdir=infra plan
```

CI runs `terraform fmt -check -recursive`, `init -backend=false` and `validate` with zero AWS credentials. Only Luke runs `terraform plan` and `terraform apply` against AWS.
