# Deploying Sonophile

A push to `main` puts that commit live on <https://sonophile.co.uk>, with no manual step. Every production AWS resource in `eu-north-1` is described in Terraform under [`infra/`](../infra/), imported from the Phase 0 and Phase 4 resources with no replacements. This page documents what is in Terraform, what stays manual, how Luke plans and applies infrastructure changes, how deploys run migrations safely, how to roll back, what it costs, and how to tear everything down.

Confirm your selected Region is `eu-north-1` in **AWS Settings** (`settings.aws.com` → View all projects → Overview → Additional Info → Region) before running any AWS or Terraform command.

## How a request reaches the app

```text
browser ──HTTPS──▶ Cloudflare ──HTTPS (Origin Certificate)──▶ Elastic IP ──▶ EC2 instance (sonophile-web SG: 443 from Cloudflare only)
                   proxy, edge TLS,                                                 │
                   SSL mode Full (strict),                              Caddy container (TLS, port 443)
                   sets CF-Connecting-IP                                            │
                                                                        app container (Next.js, port 3000, not published)
                                                                                    │  TLS (verify-full, eu-north-1 CA bundle)
                                                                                    ▼
                                                                        RDS PostgreSQL 18 (sonophile-db SG: 5432 from sonophile-web only)
```

## What is in Terraform (`infra/`)

Terraform (`= 1.17.2`, `hashicorp/aws = 6.74.0`, lockfile committed in `infra/.terraform.lock.hcl`) owns all 26 production AWS resources in `eu-north-1` (plus global IAM and AWS Budgets):

| File                                                      | Resources managed                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `infra/versions.tf`                                       | Exact Terraform and AWS provider pins; S3 remote state backend (`use_lockfile = true`, `encrypt = true`, `eu-north-1`).                                                                                                                                                                                                                                                                                                                                                                |
| `infra/variables.tf`, `infra/data.tf`, `infra/outputs.tf` | `eu-north-1`-validated `aws_region`, `alert_email`, default VPC/subnet lookups, AL2023 ARM64 AMI lookup, and non-secret outputs.                                                                                                                                                                                                                                                                                                                                                       |
| `infra/compute.tf`                                        | `sonophile-web` security group (TCP 443 from Cloudflare's 15 published IPv4 ranges only; port 22 closed), `t4g.micro` EC2 instance (`sonophile`, IMDSv2 required with hop limit 2, standard CPU credits, encrypted 8 GiB `gp3` volume), Elastic IP (`13.61.160.155`) and association.                                                                                                                                                                                                  |
| `infra/deploy.tf`                                         | `sonophile` ECR repository (immutable tags, AES-256), 10-image lifecycle policy, registry-level `SCAN_ON_PUSH` configuration, `Sonophile-Deploy` SSM Command document (reading `deploy/ssm-deploy-document.json`), `sonophile-github` CodeConnections connection, `/aws/codebuild/sonophile-deploy` CloudWatch log group (14-day retention), `sonophile-deploy` ARM CodeBuild project and `^Deploy$` webhook.                                                                          |
| `infra/iam.tf`                                            | `sonophile-instance` role, instance profile, `AmazonSSMManagedInstanceCore` attachment, and inline policies `ecr-pull`, `ssm-prod-params` and `ses-send-email`; `sonophile-codebuild-deploy` role (scoped to `sonophile-deploy` via `aws:SourceAccount` / `aws:SourceArn`) and inline `deploy` policy.                                                                                                                                                                                 |
| `infra/database.tf`                                       | `sonophile-db` security group (TCP 5432 from `sonophile-web` only), `sonophile-db-subnets` DB subnet group, `sonophile-pg18` DB parameter group (`postgres18`, where `rds.force_ssl = 1` is enforced as a system default), `sonophile-db` RDS PostgreSQL 18 `db.t4g.micro` instance (20 GiB encrypted `gp3`, private, 7-day automated backups, deletion protection ON, final snapshot `sonophile-db-final`), and `sonophile.co.uk` Amazon SES v2 domain identity (Easy DKIM RSA-2048). |
| `infra/budget.tf`                                         | `My Monthly Cost Budget` with email notifications at 85% actual, 100% actual and 100% forecast spend.                                                                                                                                                                                                                                                                                                                                                                                  |
| `infra/imports.tf`                                        | Declarative `import` blocks used to bring all 26 existing resources under Terraform without recreation.                                                                                                                                                                                                                                                                                                                                                                                |

GitHub's OIDC login is unavailable because the AWS project's managed guardrail policies deny `iam:*Provider*` on both the free and paid plans; the deploy job therefore runs inside CodeBuild (`sonophile-deploy`) with short-lived credentials from `sonophile-codebuild-deploy` (see [decision 0009](decisions/0009-codebuild-runner-instead-of-oidc.md)). All architectural decisions live in [`docs/decisions/`](decisions/README.md).

## What stays by hand (and why)

| Area                                 | What stays manual                                                                                                                                                                                                                                          | Why                                                                                                                                                                                                                               |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Terraform state bucket**           | `sonophile-tfstate-<ACCOUNT_ID>-eu-north-1` S3 bucket in `eu-north-1`                                                                                                                                                                                      | Bootstraps Terraform itself; cannot live inside the state it stores ([decision 0036](decisions/0036-terraform-foundations-and-state-backend.md)).                                                                                 |
| **Parameter Store secrets**          | `/sonophile/prod/*` `SecureString` values (`DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SES_FROM_ADDRESS`) and the RDS master password (`sonophile_admin`)                                        | Importing `aws_ssm_parameter` reads decrypted values into `terraform.tfstate`. Keeping secret values out-of-band guarantees zero secrets in code, plans or state; Terraform still owns the IAM read boundary (`ssm-prod-params`). |
| **PostgreSQL runtime role**          | `sonophile_app` role and database/schema ownership inside `sonophile-db`                                                                                                                                                                                   | SQL-level role management stays inside PostgreSQL over TLS via Session Manager; `sonophile_admin` stays in Luke's password manager only.                                                                                          |
| **Cloudflare**                       | Proxied `A` record (`sonophile.co.uk` → Elastic IP), SSL mode **Full (strict)**, **Always Use HTTPS**, minimum **TLS 1.2**, 15-year Origin Certificate, three SES DKIM `CNAME` records (DNS only / grey cloud) and `_dmarc` `TXT` record                   | Avoids storing a long-lived Cloudflare API token ([decision 0036](decisions/0036-terraform-foundations-and-state-backend.md)).                                                                                                    |
| **On-instance files**                | `/opt/sonophile/compose.yaml` (copy of `deploy/compose.yaml`), `/opt/sonophile/Caddyfile` (copy of `deploy/Caddyfile`), `/etc/sonophile/certs/origin.pem` and `.key` (`0600`, root-only)                                                                   | Certificate private key never enters git, user data or Terraform state; compose and Caddy config are copied through Session Manager when changed.                                                                                 |
| **GitHub and SES console approvals** | Repository variables `AWS_REGION` (`eu-north-1`) and `EC2_INSTANCE_ID` (`i-…`), installing the AWS Connector for GitHub app on `lukedev45/Sonophile`, completing the one-time CodeConnections OAuth handshake, and requesting Amazon SES production access | One-time external OAuth/app or AWS support approvals outside Terraform's API.                                                                                                                                                     |

## Planning and applying Terraform changes (Luke only)

Agents write HCL and run credential-free `terraform fmt -check` and `terraform validate` (also enforced by the `terraform` job in `.github/workflows/ci.yml`). Only Luke holds AWS credentials and runs `plan` and `apply` locally.

### First-time machine setup

1. Install Terraform `1.17.2` (for example with `mise use -g terraform@1.17.2`).
2. Create the gitignored backend and variable files from their committed examples:

   ```sh
   ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
   printf 'bucket = "sonophile-tfstate-%s-eu-north-1"\n' "$ACCOUNT_ID" > infra/backend.hcl
   cp infra/terraform.tfvars.example infra/terraform.tfvars
   # Edit infra/terraform.tfvars and set alert_email to your budget/alarm email address.
   ```

3. Initialise Terraform against the S3 state backend:

   ```sh
   terraform -chdir=infra init -backend-config=backend.hcl
   ```

### Routine workflow

```sh
terraform -chdir=infra fmt -check -recursive
terraform -chdir=infra plan
```

Read every line of the plan carefully. **Stop immediately** if any stateful or live resource shows a replacement (`-/+`) you did not intend. Only after reviewing the plan:

```sh
terraform -chdir=infra apply
terraform -chdir=infra plan   # confirm "No changes."
```

## Bootstrap: Terraform state bucket (run once)

Run once per AWS project in `eu-north-1` before the first `terraform init`:

```sh
export AWS_PROFILE=sonophile AWS_REGION=eu-north-1
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
TFSTATE_BUCKET="sonophile-tfstate-${ACCOUNT_ID}-eu-north-1"

aws s3api create-bucket \
  --bucket "$TFSTATE_BUCKET" \
  --region eu-north-1 \
  --create-bucket-configuration LocationConstraint=eu-north-1

aws s3api put-public-access-block \
  --bucket "$TFSTATE_BUCKET" \
  --public-access-block-configuration \
    BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true

aws s3api put-bucket-versioning \
  --bucket "$TFSTATE_BUCKET" \
  --versioning-configuration Status=Enabled

aws s3api put-bucket-encryption \
  --bucket "$TFSTATE_BUCKET" \
  --server-side-encryption-configuration \
    '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'

cat > /tmp/tfstate-bucket-policy.json <<EOF
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "DenyInsecureTransport",
      "Effect": "Deny",
      "Principal": "*",
      "Action": "s3:*",
      "Resource": [
        "arn:aws:s3:::${TFSTATE_BUCKET}",
        "arn:aws:s3:::${TFSTATE_BUCKET}/*"
      ],
      "Condition": {
        "Bool": {
          "aws:SecureTransport": "false"
        }
      }
    }
  ]
}
EOF
aws s3api put-bucket-policy \
  --bucket "$TFSTATE_BUCKET" \
  --policy file:///tmp/tfstate-bucket-policy.json
rm -f /tmp/tfstate-bucket-policy.json
```

## Managing runtime secrets out of band

All `/sonophile/prod/*` parameters are Standard `SecureString` parameters encrypted with `alias/aws/ssm` ($0/month) in `eu-north-1`. Set or rotate them from your laptop (never on the EC2 instance, whose role is read-only):

```sh
RDS_HOST=$(terraform -chdir=infra output -raw rds_endpoint)

aws ssm put-parameter --region eu-north-1 --name /sonophile/prod/DATABASE_URL --type SecureString \
  --value "postgresql://sonophile_app:<URL_ENCODED_APP_PASSWORD>@${RDS_HOST}:5432/sonophile?sslmode=verify-full" --overwrite

aws ssm put-parameter --region eu-north-1 --name /sonophile/prod/BETTER_AUTH_SECRET --type SecureString \
  --value "<64_HEX_CHAR_SECRET>" --overwrite

aws ssm put-parameter --region eu-north-1 --name /sonophile/prod/BETTER_AUTH_URL --type SecureString \
  --value "https://sonophile.co.uk" --overwrite

aws ssm put-parameter --region eu-north-1 --name /sonophile/prod/GOOGLE_CLIENT_ID --type SecureString \
  --value "<PROD_GOOGLE_CLIENT_ID>" --overwrite

aws ssm put-parameter --region eu-north-1 --name /sonophile/prod/GOOGLE_CLIENT_SECRET --type SecureString \
  --value "<PROD_GOOGLE_CLIENT_SECRET>" --overwrite

aws ssm put-parameter --region eu-north-1 --name /sonophile/prod/SES_FROM_ADDRESS --type SecureString \
  --value "noreply@sonophile.co.uk" --overwrite
```

Verify parameter names without printing secret values:

```sh
aws ssm get-parameters-by-path --region eu-north-1 --path /sonophile/prod --query 'Parameters[].Name'
```

Changes take effect on the next deploy (or by re-running the latest **Deploy** workflow run in GitHub Actions so `Sonophile-Deploy` rewrites `/etc/sonophile/app.env` and recreates `app`).

To create or rotate the least-privilege `sonophile_app` role inside PostgreSQL 18, connect to the EC2 instance through Session Manager (`aws ssm start-session --target "$(terraform -chdir=infra output -raw ec2_instance_id)"`) and run a one-off `psql` container verifying the RDS CA bundle (`sslmode=verify-full`):

```sh
curl --fail --silent --show-error --location \
  --output /tmp/rds-eu-north-1-bundle.pem \
  https://truststore.pki.rds.amazonaws.com/eu-north-1/eu-north-1-bundle.pem

sudo docker run --rm -it \
  -v /tmp/rds-eu-north-1-bundle.pem:/rds-ca.pem:ro \
  postgres:18.7-alpine3.24@sha256:0115267ab5a509022df9319c77be365cef335adb71556c75f60f5360ee247e71 \
  psql "host=<RDS_HOST> port=5432 dbname=sonophile user=sonophile_admin sslmode=verify-full sslrootcert=/rds-ca.pem"
```

Inside `psql` (first-time bootstrap):

```sql
CREATE ROLE sonophile_app WITH LOGIN PASSWORD '<APP_PASSWORD>';
ALTER DATABASE sonophile OWNER TO sonophile_app;
ALTER SCHEMA public OWNER TO sonophile_app;
GRANT ALL PRIVILEGES ON DATABASE sonophile TO sonophile_app;
GRANT ALL PRIVILEGES ON SCHEMA public TO sonophile_app;
\q
```

Then delete `/tmp/rds-eu-north-1-bundle.pem`.

## How a deploy works

`.github/workflows/deploy.yml` runs on every push to `main`:

1. **checks** runs the full CI checks again: frozen install, lint, format check, type-check, tests, build. If this job fails, nothing is deployed.
2. **deploy** runs on the `sonophile-deploy` CodeBuild project, an ARM machine matching the instance. GitHub queues the job; CodeBuild receives it through the connection's webhook, starts a runner and runs the job's steps with short-lived credentials from `sonophile-codebuild-deploy`:
   1. Prints the role it runs as.
   2. Builds the image with `COMMIT_SHA` set to the commit, smoke-tests it (health reports the commit, home page loads, not running as root, with no `DATABASE_URL` set) and pushes it to ECR tagged with the commit SHA. If that tag already exists (a re-run), it skips straight to step 3.
   3. Runs `Sonophile-Deploy` on the instance with that SHA:
      - Pulls the new image first (leaving `/opt/sonophile/.env` untouched if the pull fails).
      - Fetches `/sonophile/prod/*` via SSM Parameter Store with decryption into a root-only (`0600`) temporary file `/etc/sonophile/app.env.new` (removed automatically on exit via `trap` if anything fails) and confirms `DATABASE_URL` is present.
      - Runs `prisma migrate deploy` in a one-off container from the **new** image with `SSL_CERT_FILE=/app/certs/rds-eu-north-1-bundle.pem` verifying the RDS TLS certificate. If any migration fails, `set -eu` stops immediately and the currently running app container and `/etc/sonophile/app.env` stay untouched.
      - Promotes `/etc/sonophile/app.env.new` to `/etc/sonophile/app.env`, updates `IMAGE_TAG` in `/opt/sonophile/.env`, recreates `app` and waits for its health check, and prunes unused images.
   4. Polls `https://sonophile.co.uk/api/health` until it reports the new commit, failing if that takes more than 5 minutes.

Only one deploy runs at a time, causing under a second of downtime while the app container is replaced. `deploy/Caddyfile` forwards Cloudflare's `CF-Connecting-IP` header unchanged to `app:3000`; because `sonophile-web` accepts TCP 443 solely from Cloudflare's IPv4 ranges, `CF-Connecting-IP` cannot be spoofed directly and is used by Better Auth for per-IP rate limiting.

## Checking it from outside

```sh
curl -s https://sonophile.co.uk/api/health
# {"status":"ok","commit":"<the commit that is live>"}
```

To inspect deploy output: AWS Management Console → Systems Manager → Run Command → Command history.

If a deploy sits at "Waiting for a runner to pick up this job", check in order: `runs-on` in `.github/workflows/deploy.yml` matches `aws_codebuild_project.deploy.name` (`sonophile-deploy`); the workflow is named `Deploy` matching `aws_codebuild_webhook.deploy` (checked by `deploy/codebuild-runner.test.ts`); `sonophile-github` is `AVAILABLE` (`aws codeconnections list-connections`); and the webhook exists (`aws codebuild batch-get-projects --names sonophile-deploy --query 'projects[0].webhook'`).

## Rolling back

Only the 10 newest images are kept, so you can roll back up to 9 deploys.

**From GitHub (easiest):** Open the Deploy run for the commit you want to restore (**Actions → Deploy**), then click **Re-run all jobs**. The checks run again, the image already in ECR is reused, and the instance switches to it.

**From the command line:**

```sh
git log --first-parent --format='%H %s' -5 origin/main

aws ssm send-command --region eu-north-1 \
  --document-name Sonophile-Deploy \
  --instance-ids "$(terraform -chdir=infra output -raw ec2_instance_id)" \
  --parameters ImageTag=<COMMIT_SHA> \
  --comment "Rollback to <COMMIT_SHA>"

curl -s https://sonophile.co.uk/api/health
```

### Rolling back after a database migration

Because every Prisma migration follows the expand-and-contract rule in `AGENTS.md` (add columns or tables in one deploy; drop old ones only in a later deploy), rolling back to an older app image does **not** roll back the database schema:

1. `Sonophile-Deploy` runs `prisma migrate deploy` inside the older image, sees newer migrations already recorded in `_prisma_migrations`, applies zero changes and succeeds.
2. The older app container starts cleanly against the expanded schema and ignores new columns or tables.
3. Never run `DROP TABLE` or `DROP COLUMN` by hand during an incident rollback; fix forward in a follow-up PR or restore from RDS automated 7-day point-in-time backups if data was corrupted.

## Changing the instance by hand

`/opt/sonophile/compose.yaml`, `/opt/sonophile/Caddyfile` and `/etc/sonophile/certs/*` are not deployed automatically. After changing `deploy/compose.yaml` or `deploy/Caddyfile`, copy it onto the instance through Session Manager (`aws ssm start-session --target "$(terraform -chdir=infra output -raw ec2_instance_id)"`):

```sh
sudo tee /opt/sonophile/compose.yaml > /dev/null <<'EOF'
<paste deploy/compose.yaml here>
EOF
sudo tee /opt/sonophile/Caddyfile > /dev/null <<'EOF'
<paste deploy/Caddyfile here>
EOF
cd /opt/sonophile && sudo docker compose up --detach
```

`docker compose up` recreates only containers whose configuration changed. After replacing the Origin Certificate, run `sudo docker compose restart caddy`.

If Cloudflare updates its published IPv4 ranges (<https://www.cloudflare.com/ips-v4/>), update `cloudflare_ipv4_cidrs` in `infra/compute.tf`, run `terraform -chdir=infra plan`, and apply.

## Cost

Expected monthly cost from AWS public prices for `eu-north-1` (December 2026, USD):

| Item                                                    | Per month                         |
| ------------------------------------------------------- | --------------------------------- |
| EC2 `t4g.micro`, on demand, 730 hours                   | $6.28                             |
| Public IPv4 address (Elastic IP), $0.005/hour           | $3.65                             |
| EC2 8 GiB `gp3` root volume, $0.0836 per GB-month       | $0.67                             |
| RDS `db.t4g.micro` (PostgreSQL 18, Single-AZ, 730 h)    | $11.68                            |
| RDS 20 GiB `gp3` storage ($0.115/GB-month) + 7d backups | $2.30 (backups within 20 GiB: $0) |
| Parameter Store (standard `SecureString` parameters)    | $0.00                             |
| S3 Terraform state bucket (< 1 MB)                      | $0.00                             |
| Amazon SES ($0.10 per 1,000 sign-in emails)             | under $0.10                       |
| ECR storage ($0.10 per GB-month, under 1 GB)            | under $0.10                       |
| Systems Manager, IAM, data transfer                     | $0 at this traffic                |
| **Total, before deploys**                               | **about $24.70 (roughly £19–20)** |

Each deploy adds about $0.02 (about 5 minutes on CodeBuild `BUILD_GENERAL1_SMALL` ARM at $0.00365/minute). GitHub Actions runners stay well inside the free tier.

Monitor spend limits and plan status in **AWS Settings** (`settings.aws.com` → Billing). An Elastic IP bills even when the EC2 instance is stopped, and RDS storage continues billing while an RDS instance is stopped (AWS also restarts stopped RDS instances automatically after 7 days).

## Tearing it all down

Run in this order so Terraform can destroy every managed resource cleanly before manual bootstrap resources are removed:

1. **Disable RDS deletion protection** so Terraform can destroy `sonophile-db` (with its final snapshot `sonophile-db-final`, or set `skip_final_snapshot = true` temporarily if you want no snapshot left behind):
   - Set `deletion_protection = false` in `infra/database.tf`, run `terraform -chdir=infra plan` and `terraform -chdir=infra apply`.
2. **Destroy all Terraform-managed AWS resources** (EC2, Elastic IP, security groups, ECR, CodeBuild, CodeConnections, IAM roles/policies, SSM deploy document, CloudWatch log group, RDS, SES identity and budget):

   ```sh
   terraform -chdir=infra plan -destroy
   terraform -chdir=infra destroy
   ```

   _(If ECR is non-empty, empty it first or set `force_delete = true` on `aws_ecr_repository.app` before destroying; if a final RDS snapshot was created, delete `sonophile-db-final` afterwards once you no longer need it.)_

3. **Remove manual out-of-band secrets and external integrations:**

   ```sh
   aws ssm delete-parameters --region eu-north-1 --names \
     /sonophile/prod/DATABASE_URL \
     /sonophile/prod/BETTER_AUTH_SECRET \
     /sonophile/prod/BETTER_AUTH_URL \
     /sonophile/prod/GOOGLE_CLIENT_ID \
     /sonophile/prod/GOOGLE_CLIENT_SECRET \
     /sonophile/prod/SES_FROM_ADDRESS

   gh variable delete EC2_INSTANCE_ID
   gh variable delete AWS_REGION
   ```

   - In **Cloudflare**: delete the `sonophile.co.uk` `A` record, the three SES DKIM `CNAME` records and `_dmarc` `TXT`, and revoke the Origin Certificate (**SSL/TLS → Origin Server**).
   - In **GitHub**: uninstall the **AWS Connector for GitHub** app (**Settings → Applications → Installed GitHub Apps**) if nothing else uses it.

4. **Remove the bootstrap S3 Terraform state bucket** (only after `terraform destroy` succeeds with empty state):

   ```sh
   ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
   TFSTATE_BUCKET="sonophile-tfstate-${ACCOUNT_ID}-eu-north-1"

   aws s3api list-object-versions --bucket "$TFSTATE_BUCKET" \
     --query '{Objects: [Versions, DeleteMarkers][].{Key:Key,VersionId:VersionId}[]}' \
     --output json > /tmp/tfstate-versions.json
   aws s3api delete-objects --bucket "$TFSTATE_BUCKET" --delete file:///tmp/tfstate-versions.json
   rm -f /tmp/tfstate-versions.json
   aws s3api delete-bucket --bucket "$TFSTATE_BUCKET" --region eu-north-1
   rm -f infra/backend.hcl infra/terraform.tfvars
   ```

5. Check **AWS Billing** a day later to confirm no charges remain.
