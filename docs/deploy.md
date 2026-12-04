# Deploying Sonophile

A push to `main` puts that commit live on <https://sonophile.co.uk>, with no manual step. This page describes what exists in AWS, Cloudflare and GitHub, how to set up and undo the Phase 4 database and secrets resources, how a deploy runs migrations safely, how to roll back, and how to tear it all down.

Everything here was created by hand in Phases 0 and 4 so that none of it is a black box. Terraform imports these resources without recreating them in Phase 6.

## How a request reaches the app

```
browser ──HTTPS──▶ Cloudflare ──HTTPS (Origin Certificate)──▶ Elastic IP ──▶ EC2 instance (sonophile-web SG: 443 from Cloudflare only)
                   proxy, edge TLS,                                                 │
                   SSL mode Full (strict),                              Caddy container (TLS, port 443)
                   sets CF-Connecting-IP                                            │
                                                                        app container (Next.js, port 3000, not published)
                                                                                    │  TLS (verify-full, eu-north-1 CA bundle)
                                                                                    ▼
                                                                        RDS PostgreSQL 18 (sonophile-db SG: 5432 from sonophile-web only)
```

## What exists

### AWS (selected Region: `eu-north-1`)

Confirm your selected Region in **AWS Settings** (`settings.aws.com` → View all projects → Overview → Additional Info → Region) before running any command. All regional resources below live strictly in `eu-north-1`.

| Resource                   | Name                              | Key settings and why                                                                                                                                                                                                                                                                                                                                                                                                   |
| -------------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ECR repository             | `sonophile`                       | Immutable tags, so a commit's image can never be replaced. Basic vulnerability scan on every push (free), set at the registry level. Lifecycle policy `deploy/ecr-lifecycle-policy.json` keeps the 10 newest images.                                                                                                                                                                                                   |
| EC2 instance               | Name tag `sonophile`              | `t4g.micro` (ARM, 2 vCPU, 1 GiB), Amazon Linux 2023 arm64. No key pair. IMDSv2 required, hop limit **2** (raised from 1 in Phase 4 so the app container can call `ses:SendEmail` via temporary role credentials with zero static AWS keys; see [decision 0028](decisions/0028-rds-parameter-store-and-migrations.md)). CPU credits `standard`. Encrypted 8 GiB gp3 root volume. User data: `deploy/instance-setup.sh`. |
| Elastic IP                 | Name tag `sonophile`              | A fixed address for the DNS record, so a stop and start does not change it.                                                                                                                                                                                                                                                                                                                                            |
| Security group (web)       | `sonophile-web`                   | Inbound TCP 443 from Cloudflare's published IPv4 ranges only. Nothing else inbound, so port 22 is closed. Outbound open (ECR, Systems Manager, RDS, SES, Google OAuth, package updates).                                                                                                                                                                                                                               |
| Security group (database)  | `sonophile-db`                    | Inbound TCP 5432 allowed **only** from `sonophile-web`'s security group ID. No public ingress and no port 5432 access from the internet.                                                                                                                                                                                                                                                                               |
| DB subnet group            | `sonophile-db-subnets`            | Subnets of the default VPC in `eu-north-1` where `sonophile` runs.                                                                                                                                                                                                                                                                                                                                                     |
| DB parameter group         | `sonophile-pg18`                  | Family `postgres18`, with `rds.force_ssl = 1` so unencrypted PostgreSQL connections are rejected at the server.                                                                                                                                                                                                                                                                                                        |
| RDS PostgreSQL 18 instance | `sonophile-db`                    | `db.t4g.micro` (ARM, 2 vCPU, 1 GiB), Single-AZ, 20 GiB `gp3`, encrypted at rest, `--no-publicly-accessible`, 7-day automated backups, deletion protection ON, auto minor version upgrade ON. Master user `sonophile_admin` (Luke only); app uses least-privilege owner role `sonophile_app`.                                                                                                                           |
| Parameter Store secrets    | `/sonophile/prod/*`               | Standard `SecureString` parameters (encrypted with `alias/aws/ssm`, $0/month): `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `SES_FROM_ADDRESS` (when SES is enabled).                                                                                                                                                                                      |
| Amazon SES identity        | `sonophile.co.uk`                 | Verified domain in `eu-north-1` using Cloudflare DKIM/SPF/DMARC DNS records, sending email sign-in links from `noreply@sonophile.co.uk`.                                                                                                                                                                                                                                                                               |
| IAM role and profile       | `sonophile-instance`              | Trust: `deploy/iam/instance-trust-policy.json`. AWS managed `AmazonSSMManagedInstanceCore` (Systems Manager), plus inline `ecr-pull` (`deploy/iam/instance-ecr-pull-policy.json`), `ssm-prod-params` (`deploy/iam/instance-ssm-params-policy.json`: read `/sonophile/prod/*` only), and `ses-send-email` (`deploy/iam/instance-ses-send-policy.json`: `ses:SendEmail` for `sonophile.co.uk` only).                     |
| CodeConnections connection | `sonophile-github`                | Links AWS to GitHub through the AWS Connector for GitHub app, installed on `lukedev45/Sonophile` only. CodeBuild uses it to receive GitHub Actions jobs.                                                                                                                                                                                                                                                               |
| CodeBuild project          | `sonophile-deploy`                | `deploy/codebuild-project.json`. Hosts the deploy job as a GitHub Actions runner: ARM (`BUILD_GENERAL1_SMALL`, 2 vCPU, 4 GiB), Amazon Linux 2023 image, 20-minute timeout. Webhook `deploy/codebuild-webhook-filters.json`: only queued jobs from the workflow named `Deploy`.                                                                                                                                         |
| CloudWatch log group       | `/aws/codebuild/sonophile-deploy` | The CodeBuild project's logs, kept for 14 days.                                                                                                                                                                                                                                                                                                                                                                        |
| IAM role                   | `sonophile-codebuild-deploy`      | The deploy job's permissions. Trust: `deploy/iam/codebuild-deploy-trust-policy.json`, only the `sonophile-deploy` CodeBuild project. Inline `deploy` (`deploy/iam/codebuild-deploy-policy.json`): push to `sonophile`, run `Sonophile-Deploy` on this instance, read the result, write this project's logs, use the GitHub connection.                                                                                 |
| Systems Manager document   | `Sonophile-Deploy`                | `deploy/ssm-deploy-document.json`. Its only parameter, `ImageTag`, must be a 40-character lowercase SHA. Pulls the new image, fetches `/sonophile/prod/*` into a `0600` temp env file, runs `prisma migrate deploy` in a one-off container from the new image, and only then updates `/etc/sonophile/app.env`, `.env` and replaces the app container.                                                                  |
| Budget                     | `My Monthly Cost Budget`          | Raised from $20 to **$30 a month** in Phase 4 (AWS Billing and Cost Management console), with email alerts at 85% and 100% of actual spend and at 100% of forecast spend.                                                                                                                                                                                                                                              |

GitHub's usual way to reach AWS without stored keys, an OIDC identity provider, is not available: the project's guardrail policies deny creating IAM identity providers (`iam:*Provider*`) on both the free and paid plans. The deploy job therefore runs inside AWS CodeBuild instead, which gives it short-lived credentials from its own role. The reasoning and the alternatives are in [decision 0009](decisions/0009-codebuild-runner-instead-of-oidc.md); all decisions are indexed in [`docs/decisions/`](decisions/README.md).

On the instance:

| Path                                      | What                                                                                                                       |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `/opt/sonophile/compose.yaml`             | Copy of `deploy/compose.yaml`: the app and Caddy containers                                                                |
| `/opt/sonophile/Caddyfile`                | Copy of `deploy/Caddyfile`                                                                                                 |
| `/opt/sonophile/.env`                     | `REGISTRY=` (written once by the setup script) and `IMAGE_TAG=` (rewritten by every deploy)                                |
| `/etc/sonophile/app.env`                  | Root-only (`0600`) runtime secrets fetched from `/sonophile/prod/` on every deploy. Never in the repo, never in user data. |
| `/etc/sonophile/certs/origin.pem`, `.key` | Cloudflare Origin Certificate and its private key, root-only. Never in the repo, never in user data.                       |
| `/root/.docker/config.json`               | Tells Docker to authenticate to ECR through the credential helper, using the instance role                                 |

### Cloudflare

| Setting                 | Value                                                                                             |
| ----------------------- | ------------------------------------------------------------------------------------------------- |
| DNS                     | `A` record `sonophile.co.uk` → the Elastic IP, **proxied** (orange cloud)                         |
| SSL/TLS encryption mode | **Full (strict)**: Cloudflare connects to the origin over HTTPS and checks its certificate        |
| Origin Certificate      | Hostnames `sonophile.co.uk` and `*.sonophile.co.uk`, 15 years, installed on the instance as above |
| Always Use HTTPS        | On, so plain HTTP is redirected at Cloudflare and never reaches the instance                      |
| SES DNS records         | Three DKIM `CNAME` records from SES (`eu-north-1`) plus SPF/DMARC `TXT` records (not proxied)     |

### GitHub

Repository variables (Settings → Secrets and variables → Actions → Variables). Neither is a secret, and no AWS keys or other AWS secrets are stored in GitHub.

| Variable          | Value                  |
| ----------------- | ---------------------- |
| `AWS_REGION`      | `eu-north-1`           |
| `EC2_INSTANCE_ID` | The instance ID, `i-…` |

The AWS Connector for GitHub app is installed on the repository (Settings → GitHub Apps), with access to `lukedev45/Sonophile` only.

## Phase 4 setup commands (run by Luke before merging PR 4)

Run every command below yourself in `eu-north-1` after PR 3 merges and before PR 4 merges. Replace `<PLACEHOLDERS>` with your real values and never commit passwords or secrets.

### 0. Pre-flight: verify plan state and lookup IDs

Checking your project plan state first confirms whether RDS and SES are active on your current plan (and reminds you to monitor spend limits in **AWS Settings** → Billing).

```sh
export AWS_PROFILE=sonophile AWS_REGION=eu-north-1

# Check Free vs Paid plan state
aws freetier get-account-plan-state

# Look up your Account ID, VPC ID, Subnet IDs, Instance ID and sonophile-web SG ID
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
INSTANCE_ID=$(aws ec2 describe-instances --filters Name=tag:Name,Values=sonophile Name=instance-state-name,Values=running --query 'Reservations[0].Instances[0].InstanceId' --output text)
WEB_SG_ID=$(aws ec2 describe-security-groups --filters Name=group-name,Values=sonophile-web --query 'SecurityGroups[0].GroupId' --output text)
VPC_ID=$(aws ec2 describe-security-groups --group-ids "$WEB_SG_ID" --query 'SecurityGroups[0].VpcId' --output text)
SUBNET_IDS=$(aws ec2 describe-subnets --filters Name=vpc-id,Values="$VPC_ID" --query 'Subnets[].SubnetId' --output text)

echo "ACCOUNT_ID=$ACCOUNT_ID INSTANCE_ID=$INSTANCE_ID WEB_SG_ID=$WEB_SG_ID VPC_ID=$VPC_ID"
echo "SUBNET_IDS=$SUBNET_IDS"
```

### 1. Create the `sonophile-db` security group

Why: isolates PostgreSQL so only the EC2 instance carrying `sonophile-web` can reach TCP port `5432` — never the public internet, even inside the default VPC.

```sh
DB_SG_ID=$(aws ec2 create-security-group \
  --group-name sonophile-db \
  --description "PostgreSQL access from sonophile-web only" \
  --vpc-id "$VPC_ID" \
  --query GroupId --output text)

aws ec2 authorize-security-group-ingress \
  --group-id "$DB_SG_ID" \
  --protocol tcp \
  --port 5432 \
  --source-group "$WEB_SG_ID"
```

Undo:

```sh
aws ec2 delete-security-group --group-id "$DB_SG_ID"
```

### 2. Create the DB subnet group and custom PostgreSQL 18 parameter group

Why: RDS requires a DB subnet group spanning at least two Availability Zones in `eu-north-1`. A custom parameter group (`postgres18`) makes `rds.force_ssl = 1` explicit and auditable (default parameter groups are read-only).

```sh
# shellcheck disable=SC2086
aws rds create-db-subnet-group \
  --db-subnet-group-name sonophile-db-subnets \
  --db-subnet-group-description "Default VPC subnets for sonophile-db" \
  --subnet-ids $SUBNET_IDS

aws rds create-db-parameter-group \
  --db-parameter-group-name sonophile-pg18 \
  --db-parameter-group-family postgres18 \
  --description "Sonophile PostgreSQL 18 with forced TLS"

aws rds modify-db-parameter-group \
  --db-parameter-group-name sonophile-pg18 \
  --parameters "ParameterName=rds.force_ssl,ParameterValue=1,ApplyMethod=immediate"
```

Undo:

```sh
aws rds delete-db-parameter-group --db-parameter-group-name sonophile-pg18
aws rds delete-db-subnet-group --db-subnet-group-name sonophile-db-subnets
```

### 3. Create the RDS PostgreSQL 18 instance (`sonophile-db`)

Why: Managed PostgreSQL 18 on `db.t4g.micro` (Graviton2) gives automated 7-day point-in-time backups, encrypted gp3 storage, minor version patching, and isolated RAM away from the 1 GiB web instance. (Alternative: running Postgres in Docker on the existing EC2 saves ~$14/month, but puts backups, upgrades, and memory contention on Luke.)

Generate a strong master password locally (`openssl rand -base64 32 | tr -d '/+='`) and save it in your password manager — never put `sonophile_admin` in Parameter Store or git.

```sh
aws rds create-db-instance \
  --db-instance-identifier sonophile-db \
  --engine postgres \
  --engine-version 18 \
  --db-instance-class db.t4g.micro \
  --allocated-storage 20 \
  --storage-type gp3 \
  --storage-encrypted \
  --master-username sonophile_admin \
  --master-user-password '<ADMIN_PASSWORD>' \
  --db-name sonophile \
  --vpc-security-group-ids "$DB_SG_ID" \
  --db-subnet-group-name sonophile-db-subnets \
  --db-parameter-group-name sonophile-pg18 \
  --backup-retention-period 7 \
  --no-multi-az \
  --no-publicly-accessible \
  --auto-minor-version-upgrade \
  --deletion-protection \
  --no-enable-performance-insights

# Wait until available (takes ~5-10 minutes), then read the endpoint hostname
aws rds wait db-instance-available --db-instance-identifier sonophile-db
RDS_HOST=$(aws rds describe-db-instances \
  --db-instance-identifier sonophile-db \
  --query 'DBInstances[0].Endpoint.Address' --output text)
echo "RDS_HOST=$RDS_HOST"
```

Undo (disables deletion protection first, then deletes without a final snapshot):

```sh
aws rds modify-db-instance --db-instance-identifier sonophile-db --no-deletion-protection --apply-immediately
aws rds delete-db-instance --db-instance-identifier sonophile-db --skip-final-snapshot --delete-automated-backups
aws rds wait db-instance-deleted --db-instance-identifier sonophile-db
```

### 4. Create the least-privilege `sonophile_app` role over TLS

Why: Best practice is separating emergency admin (`sonophile_admin`, member of `rds_superuser`) from the runtime role (`sonophile_app`). `sonophile_app` owns the `sonophile` database and `public` schema so `prisma migrate deploy` can manage migrations, without holding `rds_superuser` privileges.

Connect to the EC2 instance through Session Manager (`aws ssm start-session --target "$INSTANCE_ID"`), generate a separate random password for `sonophile_app`, and run a one-off `psql` container verifying the RDS TLS certificate (`sslmode=verify-full`):

```sh
# On the EC2 instance via Session Manager:
curl --fail --silent --show-error --location \
  --output /tmp/rds-eu-north-1-bundle.pem \
  https://truststore.pki.rds.amazonaws.com/eu-north-1/eu-north-1-bundle.pem

sudo docker run --rm -it \
  -v /tmp/rds-eu-north-1-bundle.pem:/rds-ca.pem:ro \
  -e PGPASSWORD='<ADMIN_PASSWORD>' \
  postgres:18.7-alpine3.24@sha256:0115267ab5a509022df9319c77be365cef335adb71556c75f60f5360ee247e71 \
  psql "host=<RDS_HOST> port=5432 dbname=sonophile user=sonophile_admin sslmode=verify-full sslrootcert=/rds-ca.pem"
```

Inside `psql`, run:

```sql
CREATE ROLE sonophile_app WITH LOGIN PASSWORD '<APP_PASSWORD>';
ALTER DATABASE sonophile OWNER TO sonophile_app;
ALTER SCHEMA public OWNER TO sonophile_app;
GRANT ALL PRIVILEGES ON DATABASE sonophile TO sonophile_app;
GRANT ALL PRIVILEGES ON SCHEMA public TO sonophile_app;
\q
```

Then remove `/tmp/rds-eu-north-1-bundle.pem`.

Undo (inside `psql` as `sonophile_admin`):

```sql
ALTER SCHEMA public OWNER TO sonophile_admin;
ALTER DATABASE sonophile OWNER TO sonophile_admin;
REVOKE ALL PRIVILEGES ON SCHEMA public FROM sonophile_app;
REVOKE ALL PRIVILEGES ON DATABASE sonophile FROM sonophile_app;
DROP ROLE sonophile_app;
```

### 5. Store runtime secrets in Parameter Store (`/sonophile/prod/`)

Why: Standard Parameter Store `SecureString` parameters are encrypted with AWS KMS (`alias/aws/ssm`) and cost **$0/month** (compared to $0.40/secret/month in Secrets Manager). Only `sonophile-instance` can read `/sonophile/prod/*`.

URL-encode any special characters in `<APP_PASSWORD>` (or generate alphanumeric-only with `openssl rand -hex 24`) and generate `BETTER_AUTH_SECRET` with `openssl rand -base64 32`.

```sh
aws ssm put-parameter --name /sonophile/prod/DATABASE_URL --type SecureString \
  --value "postgresql://sonophile_app:<APP_PASSWORD>@${RDS_HOST}:5432/sonophile?sslmode=verify-full" --overwrite

aws ssm put-parameter --name /sonophile/prod/BETTER_AUTH_SECRET --type SecureString \
  --value "<32_BYTE_RANDOM_SECRET>" --overwrite

aws ssm put-parameter --name /sonophile/prod/BETTER_AUTH_URL --type SecureString \
  --value "https://sonophile.co.uk" --overwrite

aws ssm put-parameter --name /sonophile/prod/GOOGLE_CLIENT_ID --type SecureString \
  --value "<PROD_GOOGLE_CLIENT_ID>" --overwrite

aws ssm put-parameter --name /sonophile/prod/GOOGLE_CLIENT_SECRET --type SecureString \
  --value "<PROD_GOOGLE_CLIENT_SECRET>" --overwrite

# Add this once SES domain verification and production access are ready:
aws ssm put-parameter --name /sonophile/prod/SES_FROM_ADDRESS --type SecureString \
  --value "noreply@sonophile.co.uk" --overwrite
```

Undo:

```sh
aws ssm delete-parameters --names \
  /sonophile/prod/DATABASE_URL \
  /sonophile/prod/BETTER_AUTH_SECRET \
  /sonophile/prod/BETTER_AUTH_URL \
  /sonophile/prod/GOOGLE_CLIENT_ID \
  /sonophile/prod/GOOGLE_CLIENT_SECRET \
  /sonophile/prod/SES_FROM_ADDRESS
```

### 6. Update IAM policies, IMDSv2 hop limit (Option B), and `Sonophile-Deploy`

Why:

- `ssm-prod-params` scopes `sonophile-instance` to reading `/sonophile/prod/*` only (and `kms:Decrypt` strictly via SSM in `eu-north-1`).
- `ses-send-email` scopes `sonophile-instance` to calling `ses:SendEmail` only from `*@sonophile.co.uk` on your verified `sonophile.co.uk` identity in `eu-north-1`.
- Raising EC2 IMDSv2 hop limit from `1` to `2` lets `@aws-sdk/client-sesv2` inside the Docker app container obtain short-lived instance-role credentials automatically with **zero static AWS access keys** (works even under managed project SCPs). Trade-off: relaxes Decision 0007's container-IMDS isolation — the app container shares the instance role's read-only ECR pull and `/sonophile/prod/*` read permissions (which it already receives as env vars). Alternative (Option A): keep hop limit at `1` and create dedicated static SES credentials stored in Parameter Store.

Replace `<ACCOUNT_ID>` before uploading the two inline policies:

```sh
sed "s/<ACCOUNT_ID>/${ACCOUNT_ID}/g" deploy/iam/instance-ssm-params-policy.json > /tmp/ssm-params.json
aws iam put-role-policy \
  --role-name sonophile-instance \
  --policy-name ssm-prod-params \
  --policy-document file:///tmp/ssm-params.json
rm -f /tmp/ssm-params.json

sed "s/<ACCOUNT_ID>/${ACCOUNT_ID}/g" deploy/iam/instance-ses-send-policy.json > /tmp/ses-send.json
aws iam put-role-policy \
  --role-name sonophile-instance \
  --policy-name ses-send-email \
  --policy-document file:///tmp/ses-send.json
rm -f /tmp/ses-send.json

# Option B: allow app container to reach IMDSv2 for temporary SES role credentials
aws ec2 modify-instance-metadata-options \
  --instance-id "$INSTANCE_ID" \
  --http-tokens required \
  --http-put-response-hop-limit 2

# Update Sonophile-Deploy to the new migration-first version and make it default
NEW_DOC_VERSION=$(aws ssm update-document \
  --name Sonophile-Deploy \
  --content file://deploy/ssm-deploy-document.json \
  --document-version '$LATEST' \
  --query 'DocumentDescription.DocumentVersion' --output text)

aws ssm update-document-default-version \
  --name Sonophile-Deploy \
  --document-version "$NEW_DOC_VERSION"
```

Then copy the updated `deploy/compose.yaml` and `deploy/Caddyfile` onto `/opt/sonophile/` via Session Manager (see "Changing the instance by hand" below), and verify that a deploy runs PR 1's migration (`20261201213701_init_attempts`) and leaves `https://sonophile.co.uk/api/health` green.

Undo:

```sh
aws iam delete-role-policy --role-name sonophile-instance --policy-name ssm-prod-params
aws iam delete-role-policy --role-name sonophile-instance --policy-name ses-send-email
aws ec2 modify-instance-metadata-options \
  --instance-id "$INSTANCE_ID" \
  --http-tokens required \
  --http-put-response-hop-limit 1
aws ssm update-document-default-version --name Sonophile-Deploy --document-version 1
```

### 7. Verify `sonophile.co.uk` in Amazon SES (`eu-north-1`)

Why: Required before sending email sign-in links. If SES production access is still pending when PR 4 merges, leave `/sonophile/prod/SES_FROM_ADDRESS` unset — Google sign-in works immediately on its own, and adding `SES_FROM_ADDRESS` later enables email links on the next deploy.

```sh
aws sesv2 create-email-identity --email-identity sonophile.co.uk
aws sesv2 get-email-identity --email-identity sonophile.co.uk \
  --query 'DkimAttributes.Tokens'
```

1. Add the three DKIM `CNAME` records (`<token>._domainkey.sonophile.co.uk` → `<token>.dkim.amazonses.com`, **DNS only / grey cloud**) in Cloudflare DNS, plus a DMARC `TXT` record (`_dmarc.sonophile.co.uk` → `v=DMARC1; p=quarantine; rua=mailto:privacy@sonophile.co.uk`).
2. Wait until `aws sesv2 get-email-identity --email-identity sonophile.co.uk --query VerifiedForSendingStatus` returns `true`.
3. Request SES production access in the AWS Management Console (**Amazon SES → Account dashboard → Request production access**, region `eu-north-1`), describing transactional single-use sign-in links only (no marketing or bulk mail).

Undo:

```sh
aws sesv2 delete-email-identity --email-identity sonophile.co.uk
```

### 8. Raise the monthly budget alert to $30

In the **AWS Billing and Cost Management** console, raise `My Monthly Cost Budget` from **$20** to **$30** per month. Also check your credit balance and spend limit status in **AWS Settings** (`settings.aws.com` → Billing) and plan to upgrade to the paid plan before free credits run out.

## Phase 6 setup: Terraform state bucket (run once by Luke)

Why: Terraform stores its state in an S3 bucket in `eu-north-1` with versioning, SSE-S3 encryption (`AES256`, $0/month), all public access blocked, an HTTPS-only bucket policy, and S3 native lockfiles (`use_lockfile = true`; DynamoDB locking is deprecated). Because the state bucket bootstraps Terraform itself, it is created once by hand and stays outside Terraform state. Confirm your selected Region is `eu-north-1` in **AWS Settings** (`settings.aws.com` → View all projects → Overview → Additional Info → Region) before running these commands.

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

Create the gitignored backend config file locally and initialise Terraform (`1.17.2`):

```sh
printf 'bucket = "%s"\n' "$TFSTATE_BUCKET" > infra/backend.hcl
terraform -chdir=infra init -backend-config=backend.hcl
terraform -chdir=infra plan
```

With Terraform `1.17.2` installed locally (or via `hashicorp/terraform:1.17.2`), `terraform -chdir=infra plan` should report `No changes.` once initialised.

Undo (only if no resources are managed in state yet — permanently removes all object versions and deletes the bucket):

```sh
aws s3api list-object-versions --bucket "$TFSTATE_BUCKET" \
  --query '{Objects: [Versions, DeleteMarkers][].{Key:Key,VersionId:VersionId}[]}' \
  --output json > /tmp/tfstate-versions.json
# Only run delete-objects if /tmp/tfstate-versions.json contains objects:
aws s3api delete-objects --bucket "$TFSTATE_BUCKET" --delete file:///tmp/tfstate-versions.json || true
rm -f /tmp/tfstate-versions.json
aws s3api delete-bucket --bucket "$TFSTATE_BUCKET" --region eu-north-1
rm -f infra/backend.hcl
```

## How a deploy works

`.github/workflows/deploy.yml` runs on every push to `main`:

1. **checks** runs the full CI checks again: frozen install, lint, format check, type-check, tests, build. Branch protection is not enforced on this private repo, so the workflow does not assume the commit was reviewed. If this job fails, nothing is deployed.
2. **deploy** runs on the `sonophile-deploy` CodeBuild project, an ARM machine like the instance. GitHub queues the job; CodeBuild receives it through the connection's webhook, starts a runner and runs the job's steps with the credentials of `sonophile-codebuild-deploy`. The job:
   1. Prints the role it runs as.
   2. Builds the image with `COMMIT_SHA` set to the commit, smoke-tests it (health reports the commit, home page loads, not running as root, with no `DATABASE_URL` set) and pushes it to ECR tagged with the commit SHA. If that tag already exists (a re-run), it skips straight to step 3.
   3. Runs `Sonophile-Deploy` on the instance with that SHA:
      - Pulls the new image first (leaving `/opt/sonophile/.env` untouched if the pull fails).
      - Fetches `/sonophile/prod/*` via SSM Parameter Store with decryption into a root-only (`0600`) temporary file `/etc/sonophile/app.env.new` (removed automatically on exit via `trap` if anything fails) and confirms `DATABASE_URL` is present.
      - Runs `prisma migrate deploy` in a one-off container from the **new** image with `SSL_CERT_FILE=/app/certs/rds-eu-north-1-bundle.pem` verifying the RDS TLS certificate. If any migration fails, `set -eu` stops immediately and the currently running app container and `/etc/sonophile/app.env` stay untouched.
      - Promotes `/etc/sonophile/app.env.new` to `/etc/sonophile/app.env`, updates `IMAGE_TAG` in `/opt/sonophile/.env`, recreates `app` and waits for its health check, and prunes unused images.
   4. Polls `https://sonophile.co.uk/api/health` until it reports the new commit, and fails if that takes more than 5 minutes.

Only one deploy runs at a time. A deploy causes under a second of downtime while the app container is replaced. Container logs are capped by `json-file` rotation (`max-size: 10m`, `max-file: 3`) in `deploy/compose.yaml` and `/etc/docker/daemon.json` so logs cannot fill the 8 GiB volume.

`deploy/Caddyfile` forwards Cloudflare's `CF-Connecting-IP` header unchanged to `app:3000`. Because `sonophile-web` accepts TCP 443 solely from Cloudflare's published IP ranges, `CF-Connecting-IP` cannot be spoofed by direct callers and is used by Better Auth for per-IP rate limiting.

If the new image fails its health check on the instance, the deploy fails and the broken container stays running: there is no automatic rollback. Roll back by hand (below). The smoke test in step 2 makes this unlikely, because it runs the same health check before the image is pushed.

## Checking it from outside

```sh
curl -s https://sonophile.co.uk/api/health
# {"status":"ok","commit":"<the commit that is live>"}
```

To see what the instance did on a deploy: AWS Management Console → Systems Manager → Run Command → Command history → the command → Output. The deploy job also prints the output.

If the deploy job sits at "Waiting for a runner to pick up this job", CodeBuild never received it. Check, in this order: the `runs-on` label still names `sonophile-deploy`; the workflow is still named `Deploy` (the webhook filter matches that name exactly); the connection `sonophile-github` is `AVAILABLE` (`aws codeconnections list-connections`); the project's webhook exists (`aws codebuild batch-get-projects --names sonophile-deploy --query 'projects[0].webhook'`). The test `deploy/codebuild-runner.test.ts` checks the first two.

## Rolling back

Only the 10 newest images are kept, so you can go back up to 9 deploys.

**From GitHub (easiest).** Open the Deploy run for the commit you want to go back to (Actions → Deploy), then Re-run all jobs. The checks run again, the image already in ECR is reused, and the instance switches to it.

**From the command line.** Find the commit to go back to, then run the deploy document with it:

```sh
git log --first-parent --format='%H %s' -5 origin/main

aws ssm send-command --profile sonophile --region eu-north-1 \
  --document-name Sonophile-Deploy \
  --instance-ids <INSTANCE_ID> \
  --parameters ImageTag=<COMMIT_SHA> \
  --comment "Rollback to <COMMIT_SHA>"

curl -s https://sonophile.co.uk/api/health
```

A rollback lasts until the next push to `main`, which deploys that commit as usual. To stay rolled back, revert the bad commit on `main` through a pull request.

### Rolling back after a database migration

Because every Prisma migration follows the expand-and-contract rule in `AGENTS.md` (add columns or tables in one deploy; drop old ones only in a later deploy), rolling back to the previous app image does **not** roll back the database schema:

1. `Sonophile-Deploy` runs `prisma migrate deploy` inside the older image, which sees the newer migration already recorded in `_prisma_migrations`, applies zero changes, and succeeds.
2. The older app container starts cleanly against the expanded schema and ignores any newly added columns or tables.
3. Never run `DROP TABLE` / `DROP COLUMN` by hand during an incident rollback; instead, fix forward in a follow-up PR or restore from RDS automated backups (7-day point-in-time recovery) if data was corrupted.

## Changing the instance by hand

`compose.yaml`, `Caddyfile` and the certificate are not deployed automatically. After changing one of them in the repo, copy it onto the instance through Session Manager (AWS Management Console → EC2 → the instance → Connect → Session Manager, or `aws ssm start-session --target <INSTANCE_ID>` with the Session Manager plugin installed):

```sh
sudo tee /opt/sonophile/compose.yaml > /dev/null <<'EOF'
<paste deploy/compose.yaml here>
EOF
sudo tee /opt/sonophile/Caddyfile > /dev/null <<'EOF'
<paste deploy/Caddyfile here>
EOF
cd /opt/sonophile && sudo docker compose up --detach
```

`docker compose up` only recreates containers whose configuration changed. After replacing the certificate, run `sudo docker compose restart caddy`.

If Cloudflare changes its IP ranges (<https://www.cloudflare.com/ips/>), add or remove the matching rules on `sonophile-web`.

## Cost

Expected monthly cost, from AWS's public prices for `eu-north-1` (December 2026, USD):

| Item                                                  | Per month                         |
| ----------------------------------------------------- | --------------------------------- |
| EC2 `t4g.micro`, on demand, 730 hours                 | $6.28                             |
| Public IPv4 address (Elastic IP), $0.005/hour         | $3.65                             |
| EC2 8 GiB gp3 root volume, $0.0836 per GB-month       | $0.67                             |
| RDS `db.t4g.micro` (PostgreSQL 18, Single-AZ, 730 h)  | $11.68                            |
| RDS 20 GiB gp3 storage ($0.115/GB-month) + 7d backups | $2.30 (backups within 20 GiB: $0) |
| Parameter Store (standard `SecureString` parameters)  | $0.00                             |
| Amazon SES ($0.10 per 1,000 sign-in emails)           | under $0.10                       |
| ECR storage, $0.10 per GB-month, under 1 GB           | under $0.10                       |
| Systems Manager, IAM, data transfer                   | $0 at this traffic                |
| **Total, before deploys**                             | **about $24.70 (roughly £19–20)** |

Each deploy adds about $0.02: the deploy job runs for about 5 minutes on CodeBuild's ARM small machine at $0.00365 a minute. CodeBuild logs in CloudWatch, kept for 14 days, cost a fraction of a cent.

GitHub Actions: the checks job uses about 1 minute of GitHub runner time per deploy, well inside the free plan's included $12 a month.

The project starts on the AWS **free plan** ($100 of credits). With RDS added, credits now last roughly **4 months** rather than 6. Before those credits run out, upgrade the project to the paid plan in **AWS Settings** (`settings.aws.com` → Billing), or the project is paused and the site goes down. Keep the $30 monthly budget alert active in the AWS Billing and Cost Management console.

An Elastic IP is billed even when the EC2 instance is stopped, and RDS storage continues billing while an RDS instance is stopped (RDS also automatically restarts stopped instances after 7 days).

## Tearing it all down

Run in this order; later steps fail while earlier resources still use them. Replace the placeholders with your values.

```sh
export AWS_PROFILE=sonophile AWS_REGION=eu-north-1

# 1. Stop deploys
aws codebuild delete-webhook --project-name sonophile-deploy
aws codebuild delete-project --name sonophile-deploy
aws logs delete-log-group --log-group-name /aws/codebuild/sonophile-deploy
gh variable delete EC2_INSTANCE_ID
gh variable delete AWS_REGION

# 2. Cloudflare (dashboard): delete the sonophile.co.uk A record and SES DKIM/DMARC
#    records, then revoke the Origin Certificate under SSL/TLS -> Origin Server.

# 3. Database and secrets (disable deletion protection first)
aws rds modify-db-instance --db-instance-identifier sonophile-db --no-deletion-protection --apply-immediately
aws rds delete-db-instance --db-instance-identifier sonophile-db --skip-final-snapshot --delete-automated-backups
aws rds wait db-instance-deleted --db-instance-identifier sonophile-db
aws rds delete-db-subnet-group --db-subnet-group-name sonophile-db-subnets
aws rds delete-db-parameter-group --db-parameter-group-name sonophile-pg18
aws ec2 delete-security-group --group-id <DB_SECURITY_GROUP_ID>
aws ssm delete-parameters --names \
  /sonophile/prod/DATABASE_URL \
  /sonophile/prod/BETTER_AUTH_SECRET \
  /sonophile/prod/BETTER_AUTH_URL \
  /sonophile/prod/GOOGLE_CLIENT_ID \
  /sonophile/prod/GOOGLE_CLIENT_SECRET \
  /sonophile/prod/SES_FROM_ADDRESS
aws sesv2 delete-email-identity --email-identity sonophile.co.uk

# 4. Instance, address and web firewall. The Elastic IP keeps billing until released.
aws ec2 terminate-instances --instance-ids <INSTANCE_ID>
aws ec2 wait instance-terminated --instance-ids <INSTANCE_ID>
aws ec2 release-address --allocation-id <EIP_ALLOCATION_ID>
aws ec2 delete-security-group --group-id <WEB_SECURITY_GROUP_ID>

# 5. Deploy document and images
aws ssm delete-document --name Sonophile-Deploy
aws ecr delete-repository --repository-name sonophile --force

# 6. IAM
aws iam remove-role-from-instance-profile --instance-profile-name sonophile-instance --role-name sonophile-instance
aws iam delete-instance-profile --instance-profile-name sonophile-instance
aws iam delete-role-policy --role-name sonophile-instance --policy-name ecr-pull
aws iam delete-role-policy --role-name sonophile-instance --policy-name ssm-prod-params
aws iam delete-role-policy --role-name sonophile-instance --policy-name ses-send-email
aws iam detach-role-policy --role-name sonophile-instance --policy-arn arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore
aws iam delete-role --role-name sonophile-instance
aws iam delete-role-policy --role-name sonophile-codebuild-deploy --policy-name deploy
aws iam delete-role --role-name sonophile-codebuild-deploy

# 7. The GitHub connection, then uninstall the AWS Connector for GitHub app
#    in GitHub (Settings -> Applications -> Installed GitHub Apps) if nothing
#    else uses it.
aws codeconnections delete-connection --connection-arn <CONNECTION_ARN>
```

To find the IDs: `aws ec2 describe-instances --filters Name=tag:Name,Values=sonophile --query 'Reservations[].Instances[].InstanceId'`, `aws ec2 describe-addresses --filters Name=tag:Name,Values=sonophile --query 'Addresses[].AllocationId'`, `aws ec2 describe-security-groups --filters Name=group-name,Values=sonophile-web --query 'SecurityGroups[].GroupId'` and `aws ec2 describe-security-groups --filters Name=group-name,Values=sonophile-db --query 'SecurityGroups[].GroupId'`.

Then check AWS Billing a day later to confirm nothing is still being charged.
