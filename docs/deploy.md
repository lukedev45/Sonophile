# Deploying Sonophile

A push to `main` puts that commit live on <https://sonophile.co.uk>, with no manual step. This page describes what exists in AWS, Cloudflare and GitHub, how a deploy works, how to roll back, and how to tear it all down.

Everything here was created by hand in Phase 0 so that none of it is a black box. Terraform replaces the manual setup in Phase 6.

## How a request reaches the app

```
browser ──HTTPS──▶ Cloudflare ──HTTPS (Origin Certificate)──▶ Elastic IP ──▶ EC2 instance
                   proxy, edge TLS,                               security group:
                   SSL mode Full (strict)                         443 from Cloudflare only
                                                                        │
                                                    Caddy container (TLS, port 443)
                                                                        │
                                                    app container (Next.js, port 3000, not published)
```

## What exists

### AWS (project Region eu-north-1)

| Resource                   | Name                              | Key settings and why                                                                                                                                                                                                                                                                                                                   |
| -------------------------- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ECR repository             | `sonophile`                       | Immutable tags, so a commit's image can never be replaced. Basic vulnerability scan on every push (free), set at the registry level. Lifecycle policy `deploy/ecr-lifecycle-policy.json` keeps the 10 newest images.                                                                                                                   |
| EC2 instance               | Name tag `sonophile`              | `t4g.micro` (ARM, 2 vCPU, 1 GiB), Amazon Linux 2023 arm64. No key pair. IMDSv2 required, hop limit 1, so containers cannot reach the instance role's credentials. CPU credits `standard`, so bursts throttle instead of costing extra. Encrypted 8 GiB gp3 root volume. User data: `deploy/instance-setup.sh`.                         |
| Elastic IP                 | Name tag `sonophile`              | A fixed address for the DNS record, so a stop and start does not change it.                                                                                                                                                                                                                                                            |
| Security group             | `sonophile-web`                   | Inbound TCP 443 from Cloudflare's published IPv4 ranges only. Nothing else inbound, so port 22 is closed. Outbound open (ECR, Systems Manager, package updates).                                                                                                                                                                       |
| IAM role and profile       | `sonophile-instance`              | Trust: `deploy/iam/instance-trust-policy.json`. AWS managed `AmazonSSMManagedInstanceCore` (Systems Manager), plus inline `ecr-pull` (`deploy/iam/instance-ecr-pull-policy.json`): pull from `sonophile` only.                                                                                                                         |
| CodeConnections connection | `sonophile-github`                | Links AWS to GitHub through the AWS Connector for GitHub app, installed on `lukedev45/Sonophile` only. CodeBuild uses it to receive GitHub Actions jobs.                                                                                                                                                                               |
| CodeBuild project          | `sonophile-deploy`                | `deploy/codebuild-project.json`. Hosts the deploy job as a GitHub Actions runner: ARM (`BUILD_GENERAL1_SMALL`, 2 vCPU, 4 GiB), Amazon Linux 2023 image, 20-minute timeout. Webhook `deploy/codebuild-webhook-filters.json`: only queued jobs from the workflow named `Deploy`.                                                         |
| CloudWatch log group       | `/aws/codebuild/sonophile-deploy` | The CodeBuild project's logs, kept for 14 days.                                                                                                                                                                                                                                                                                        |
| IAM role                   | `sonophile-codebuild-deploy`      | The deploy job's permissions. Trust: `deploy/iam/codebuild-deploy-trust-policy.json`, only the `sonophile-deploy` CodeBuild project. Inline `deploy` (`deploy/iam/codebuild-deploy-policy.json`): push to `sonophile`, run `Sonophile-Deploy` on this instance, read the result, write this project's logs, use the GitHub connection. |
| Systems Manager document   | `Sonophile-Deploy`                | `deploy/ssm-deploy-document.json`. Its only parameter, `ImageTag`, must be a 40-character lowercase SHA, so the deploy role cannot run any other command on the instance.                                                                                                                                                              |
| Budget                     | `My Monthly Cost Budget`          | $20 a month, with email alerts at 85% and 100% of actual spend and at 100% of forecast spend.                                                                                                                                                                                                                                          |

GitHub's usual way to reach AWS without stored keys, an OIDC identity provider, is not available: the project's guardrail policies deny creating IAM identity providers (`iam:*Provider*`) on both the free and paid plans. The deploy job therefore runs inside AWS CodeBuild instead, which gives it short-lived credentials from its own role. The reasoning and the alternatives are in [decision 0009](decisions/0009-codebuild-runner-instead-of-oidc.md); all decisions are indexed in [`docs/decisions/`](decisions/README.md).

On the instance:

| Path                                      | What                                                                                                 |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `/opt/sonophile/compose.yaml`             | Copy of `deploy/compose.yaml`: the app and Caddy containers                                          |
| `/opt/sonophile/Caddyfile`                | Copy of `deploy/Caddyfile`                                                                           |
| `/opt/sonophile/.env`                     | `REGISTRY=` (written once by the setup script) and `IMAGE_TAG=` (rewritten by every deploy)          |
| `/etc/sonophile/certs/origin.pem`, `.key` | Cloudflare Origin Certificate and its private key, root-only. Never in the repo, never in user data. |
| `/root/.docker/config.json`               | Tells Docker to authenticate to ECR through the credential helper, using the instance role           |

### Cloudflare

| Setting                 | Value                                                                                             |
| ----------------------- | ------------------------------------------------------------------------------------------------- |
| DNS                     | `A` record `sonophile.co.uk` → the Elastic IP, **proxied** (orange cloud)                         |
| SSL/TLS encryption mode | **Full (strict)**: Cloudflare connects to the origin over HTTPS and checks its certificate        |
| Origin Certificate      | Hostnames `sonophile.co.uk` and `*.sonophile.co.uk`, 15 years, installed on the instance as above |
| Always Use HTTPS        | On, so plain HTTP is redirected at Cloudflare and never reaches the instance                      |

### GitHub

Repository variables (Settings → Secrets and variables → Actions → Variables). Neither is a secret, and no AWS keys or other AWS secrets are stored in GitHub.

| Variable          | Value                  |
| ----------------- | ---------------------- |
| `AWS_REGION`      | `eu-north-1`           |
| `EC2_INSTANCE_ID` | The instance ID, `i-…` |

The AWS Connector for GitHub app is installed on the repository (Settings → GitHub Apps), with access to `lukedev45/Sonophile` only.

## How a deploy works

`.github/workflows/deploy.yml` runs on every push to `main`:

1. **checks** runs the full CI checks again: frozen install, lint, format check, type-check, tests, build. Branch protection is not enforced on this private repo, so the workflow does not assume the commit was reviewed. If this job fails, nothing is deployed.
2. **deploy** runs on the `sonophile-deploy` CodeBuild project, an ARM machine like the instance. GitHub queues the job; CodeBuild receives it through the connection's webhook, starts a runner and runs the job's steps with the credentials of `sonophile-codebuild-deploy`. The job:
   1. Prints the role it runs as.
   2. Builds the image with `COMMIT_SHA` set to the commit, smoke-tests it (health reports the commit, home page loads, not running as root) and pushes it to ECR tagged with the commit SHA. If that tag already exists (a re-run), it skips straight to step 3.
   3. Runs `Sonophile-Deploy` on the instance with that SHA. The instance pulls the new image first (leaving `.env` untouched if the pull fails), then records the tag in `.env`, recreates the app container and waits for its health check, and removes images no container uses.
   4. Polls `https://sonophile.co.uk/api/health` until it reports the new commit, and fails if that takes more than 5 minutes.

Only one deploy runs at a time. A deploy causes under a second of downtime while the app container is replaced. Container logs are capped by `json-file` rotation (`max-size: 10m`, `max-file: 3`) in `deploy/compose.yaml` and `/etc/docker/daemon.json` so logs cannot fill the 8 GiB volume.

> **Note for Phase 4:** Caddy does not yet declare Cloudflare's IP ranges in `trusted_proxies`, so `X-Forwarded-For` reflects Cloudflare's edge IP. When accounts and rate limiting arrive, read `CF-Connecting-IP` (only trusted because the security group allows port 443 from Cloudflare alone) or add `trusted_proxies` to `deploy/Caddyfile`.

If the new image fails its health check on the instance, the deploy fails but the broken container stays running: there is no automatic rollback. Roll back by hand (below). The smoke test in step 2 makes this unlikely, because it runs the same health check before the image is pushed.

## Checking it from outside

```sh
curl -s https://sonophile.co.uk/api/health
# {"status":"ok","commit":"<the commit that is live>"}
```

To see what the instance did on a deploy: AWS console → Systems Manager → Run Command → Command history → the command → Output. The deploy job also prints the output.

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

## Changing the instance by hand

`compose.yaml`, `Caddyfile` and the certificate are not deployed automatically. After changing one of them in the repo, copy it onto the instance through Session Manager (AWS console → EC2 → the instance → Connect → Session Manager, or `aws ssm start-session --target <INSTANCE_ID>` with the Session Manager plugin installed):

```sh
sudo tee /opt/sonophile/Caddyfile > /dev/null <<'EOF'
<paste the new file here>
EOF
cd /opt/sonophile && sudo docker compose up --detach
```

`docker compose up` only recreates containers whose configuration changed. After replacing the certificate, run `sudo docker compose restart caddy`.

If Cloudflare changes its IP ranges (<https://www.cloudflare.com/ips/>), add or remove the matching rules on `sonophile-web`.

## Cost

Expected monthly cost, from AWS's public prices for eu-north-1 (November 2026, USD):

| Item                                          | Per month                       |
| --------------------------------------------- | ------------------------------- |
| `t4g.micro`, on demand, 730 hours             | $6.28                           |
| Public IPv4 address (Elastic IP), $0.005/hour | $3.65                           |
| 8 GiB gp3 volume, $0.0836 per GB-month        | $0.67                           |
| ECR storage, $0.10 per GB-month, under 1 GB   | under $0.10                     |
| Systems Manager, IAM, data transfer           | $0 at this traffic              |
| **Total, before deploys**                     | **about $10.70 (roughly £8–9)** |

Each deploy adds about $0.02: the deploy job runs for about 5 minutes on CodeBuild's ARM small machine at $0.00365 a minute. CodeBuild's free tier (100 build minutes a month) may cover this too, but the AWS price list only names the x86 machine for it, so the cost above assumes it does not. CodeBuild logs in CloudWatch, kept for 14 days, cost a fraction of a cent.

GitHub Actions: the checks job uses about 1 minute of GitHub runner time per deploy, well inside the free plan's included $12 a month.

The account is on the AWS **free plan**: $100 of credits, which cover this for about 6 months. When the free plan ends (after 6 months, or sooner if the credits run out), the account must be upgraded to the paid plan in AWS Settings, or it is closed and the site goes down. Upgrade before then. The $20 monthly budget alerts stay in place either way.

An Elastic IP is billed even when the instance is stopped. Stopping the instance saves the instance cost but not the address.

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

# 2. Cloudflare (dashboard): delete the sonophile.co.uk DNS record, then revoke
#    the Origin Certificate under SSL/TLS → Origin Server.

# 3. Instance, address and firewall. The Elastic IP keeps billing until released.
aws ec2 terminate-instances --instance-ids <INSTANCE_ID>
aws ec2 wait instance-terminated --instance-ids <INSTANCE_ID>
aws ec2 release-address --allocation-id <EIP_ALLOCATION_ID>
aws ec2 delete-security-group --group-id <SECURITY_GROUP_ID>

# 4. Deploy document and images
aws ssm delete-document --name Sonophile-Deploy
aws ecr delete-repository --repository-name sonophile --force

# 5. IAM
aws iam remove-role-from-instance-profile --instance-profile-name sonophile-instance --role-name sonophile-instance
aws iam delete-instance-profile --instance-profile-name sonophile-instance
aws iam delete-role-policy --role-name sonophile-instance --policy-name ecr-pull
aws iam detach-role-policy --role-name sonophile-instance --policy-arn arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore
aws iam delete-role --role-name sonophile-instance
aws iam delete-role-policy --role-name sonophile-codebuild-deploy --policy-name deploy
aws iam delete-role --role-name sonophile-codebuild-deploy

# 6. The GitHub connection, then uninstall the AWS Connector for GitHub app
#    in GitHub (Settings → Applications → Installed GitHub Apps) if nothing
#    else uses it.
aws codeconnections delete-connection --connection-arn <CONNECTION_ARN>
```

To find the IDs: `aws ec2 describe-instances --filters Name=tag:Name,Values=sonophile --query 'Reservations[].Instances[].InstanceId'`, `aws ec2 describe-addresses --filters Name=tag:Name,Values=sonophile --query 'Addresses[].AllocationId'` and `aws ec2 describe-security-groups --filters Name=group-name,Values=sonophile-web --query 'SecurityGroups[].GroupId'`.

Then check AWS Billing a day later to confirm nothing is still being charged.
