# Sonophile Operations Runbook

Operational procedures for monitoring, responding to alerts and verifying production health in `eu-north-1`. Confirm your selected Region is `eu-north-1` in **AWS Settings** (`settings.aws.com` → View all projects → Overview → Additional Info → Region) before running any AWS command.

## Quick diagnostics

```sh
# 1. Public health check (confirms Cloudflare, Caddy, Next.js and running commit SHA)
curl --silent --show-error https://sonophile.co.uk/api/health

# 2. Recent CloudWatch application and proxy logs (last 30 minutes)
aws logs tail /sonophile/app --region eu-north-1 --since 30m
aws logs tail /sonophile/caddy --region eu-north-1 --since 30m

# 3. Connect to EC2 via Systems Manager Session Manager (no SSH port open)
aws ssm start-session --region eu-north-1 \
  --target "$(terraform -chdir=infra output -raw ec2_instance_id)"

# Inside EC2 (Docker Engine 25 dual-logging keeps `docker logs` working alongside awslogs):
cd /opt/sonophile
sudo docker compose ps
sudo docker logs --tail 100 sonophile-app-1
sudo docker logs --tail 100 sonophile-caddy-1
```

## CloudWatch alarms (`sonophile-alarms`)

All five alarms notify `sonophile-alarms` (email to `var.alert_email`).

### 1. `sonophile-ec2-status-check-system`

- **Condition:** `AWS/EC2 StatusCheckFailed_System >= 1` for 2 consecutive 60-second periods.
- **Automatic action:** Triggers `arn:aws:automate:eu-north-1:ec2:recover` (migrates the EC2 instance onto healthy underlying hardware while keeping its instance ID, Elastic IP and EBS root volume) and emails Luke.
- **What to check:**
  1. Wait 3–5 minutes for automatic recovery, then confirm instance state and health:
     ```sh
     aws ec2 describe-instance-status --region eu-north-1 \
       --instance-ids "$(terraform -chdir=infra output -raw ec2_instance_id)"
     curl --silent --show-error https://sonophile.co.uk/api/health
     ```
  2. Connect via Session Manager and check `sudo docker compose ps` — both `app` and `caddy` have `restart: unless-stopped` and should come back automatically.
  3. If recovery did not clear the failure, stop and start the instance (`aws ec2 stop-instances` -> wait -> `aws ec2 start-instances`); the Elastic IP association stays attached.

### 2. `sonophile-ec2-cpu-credits-low`

- **Condition:** `AWS/EC2 CPUCreditBalance < 30` (Average over 300s, 2 of 3 periods).
- **Meaning:** The `t4g.micro` (`standard` credits) has been running above its 10% baseline CPU long enough to burn through burst credits; if credits reach 0, CPU throttles to baseline and requests slow down.
- **What to check:**
  1. Inspect `/sonophile/caddy` logs and Cloudflare analytics for request spikes or scraping.
  2. On EC2 via Session Manager, run `top -b -n 1` and `sudo docker stats --no-stream` to identify whether `app`, `caddy`, or an OS update (`dnf`) is using CPU.
  3. Check `/sonophile/app` and Sentry EU for tight error loops.
- **Recovery:** If traffic is abusive, tighten Cloudflare WAF rate-limiting rules; if legitimate growth sustains high CPU, resize to `t4g.small` via Terraform (`infra/compute.tf`).

### 3. `sonophile-rds-cpu-high`

- **Condition:** `AWS/RDS CPUUtilization >= 80%` (Average over 300s, 3 of 3 periods = 15 minutes).
- **Meaning:** Sustained heavy query load on `db.t4g.micro`.
- **What to check:**
  1. Check `/sonophile/app` logs and Sentry EU for failing/retrying queries or unusual `/api/me/summary` / `/api/attempts` traffic.
  2. Connect to PostgreSQL 18 over TLS via Session Manager (see `docs/deploy.md`) and inspect active queries:
     ```sql
     SELECT pid, now() - query_start AS duration, state, left(query, 120)
     FROM pg_stat_activity
     WHERE state <> 'idle'
     ORDER BY duration DESC;
     ```
- **Recovery:** Cancel any runaway ad-hoc query (`SELECT pg_cancel_backend(<pid>);`), fix missing indexes in a migration PR, or scale instance class via `infra/database.tf`.

### 4. `sonophile-rds-free-storage-low`

- **Condition:** `AWS/RDS FreeStorageSpace < 2 GiB` (`2147483648` bytes, Average over 300s, 2 of 2 periods).
- **Meaning:** Less than 2 GiB left of the 20 GiB `gp3` volume; if storage fills to 0, PostgreSQL stops accepting writes (`STORAGE_FULL`).
- **What to check:**
  1. Check largest tables and WAL/bloat inside PostgreSQL:
     ```sql
     SELECT relname, pg_size_pretty(pg_total_relation_size(relid)) AS total_size
     FROM pg_catalog.pg_statio_user_tables
     ORDER BY pg_total_relation_size(relid) DESC;
     ```
  2. Check for stalled replication slots (`SELECT * FROM pg_replication_slots;`) or expired Better Auth sessions/verification tokens not being cleaned up.
- **Recovery:** Increase `allocated_storage` in `infra/database.tf` (RDS supports online storage increases with zero downtime, once every 6 hours) and apply via Terraform.

### 5. `sonophile-rds-connections-high`

- **Condition:** `AWS/RDS DatabaseConnections >= 60` (Average over 300s, 2 of 3 periods; `db.t4g.micro` allows ~108 max connections and Sonophile's `pg.Pool` caps at `max: 5`).
- **Meaning:** A healthy single app container uses at most 5 connections; 60+ connections signals leaked pools, stuck migration containers or repeated restarts.
- **What to check:**
  1. On EC2, check for stray containers (`sudo docker ps -a`) or restart loops (`sudo docker compose ps`).
  2. Inside PostgreSQL, check connection counts by application/state:
     ```sql
     SELECT application_name, state, count(*)
     FROM pg_stat_activity
     GROUP BY application_name, state
     ORDER BY count DESC;
     ```
- **Recovery:** Restart `app` (`cd /opt/sonophile && sudo docker compose restart app`) to release leaked connections cleanly, then investigate root cause in `/sonophile/app` logs and Sentry EU.

## Sentry EU setup and verification

1. **Create the Sentry project (EU data region):**
   - Sign in at <https://de.sentry.io/> (confirm **EU / Frankfurt** data region).
   - Create a **Next.js** project named `sonophile`.
   - Set GitHub repository variables (**Settings → Secrets and variables → Actions → Variables**):
     - `NEXT_PUBLIC_SENTRY_DSN` = your `https://...@o....ingest.de.sentry.io/...` DSN
     - `SENTRY_ORG` = your Sentry org slug
     - `SENTRY_PROJECT` = `sonophile`
   - Store the same EU DSN in Parameter Store for server-side events, and store a Sentry **Internal Integration / Auth Token** with `project:releases` + `org:read` scope in `/sonophile/deploy/SENTRY_AUTH_TOKEN` (readable only by `sonophile-codebuild-deploy`, never `sonophile-instance`):
     ```sh
     aws ssm put-parameter --region eu-north-1 \
       --name /sonophile/prod/SENTRY_DSN \
       --type SecureString \
       --value "<YOUR_EU_SENTRY_DSN>" --overwrite

     aws ssm put-parameter --region eu-north-1 \
       --name /sonophile/deploy/SENTRY_AUTH_TOKEN \
       --type SecureString \
       --value "<YOUR_SENTRY_AUTH_TOKEN>" --overwrite
     ```
2. **Configure Sentry Uptime Monitor (free Developer plan):**
   - In Sentry EU → **Alerts / Uptime Monitors → Create Monitor**:
     - URL: `https://sonophile.co.uk/api/health`
     - Expected status: `200`, body contains `"status":"ok"`
     - Notification: email Luke on failure/recovery.
3. **Verify one real Sentry event safely (no public crash route needed):**
   - After deploying with `NEXT_PUBLIC_SENTRY_DSN` set, trigger a controlled client error from your own browser DevTools console on `https://sonophile.co.uk` (or trigger one server error via a one-off `node -e` inside the deployed container with `SENTRY_DSN`) — or open an invalid test error in a local production build pointed at the EU DSN.
   - Open the event in <https://de.sentry.io/> and verify:
     - Clean original TypeScript stack trace (source maps uploaded & `.map` files absent from `/_next/static/`).
     - Zero user ID, zero email address, zero IP address (`user` absent), zero cookies/auth headers, zero session replay attached.

## Testing an alarm safely

Confirm SNS email delivery end to end without breaking production:

```sh
aws cloudwatch set-alarm-state --region eu-north-1 \
  --alarm-name sonophile-rds-cpu-high \
  --state-value ALARM \
  --state-reason "Phase 6 verification test"
```

Wait 1–2 minutes and verify the alarm email arrives. CloudWatch automatically returns the alarm to `OK` on the next 5-minute evaluation period (sending an `OK` recovery email too).

## Checking CloudWatch Logs cost after 1 week

After copying the updated `deploy/compose.yaml` to `/opt/sonophile/compose.yaml` and running `cd /opt/sonophile && sudo docker compose up --detach`:

1. Confirm `sudo docker logs --tail 20 sonophile-app-1` still prints logs on EC2 (proving Docker Engine 25 dual-logging is active).
2. Confirm events appear in both `/sonophile/app` and `/sonophile/caddy`:
   ```sh
   aws logs tail /sonophile/app --region eu-north-1 --since 15m
   aws logs tail /sonophile/caddy --region eu-north-1 --since 15m
   ```
3. One week later, verify total stored/ingested bytes stay well inside the 5 GB/month Always Free tier:
   ```sh
   aws logs describe-log-groups --region eu-north-1 \
     --log-group-name-prefix /sonophile/ \
     --query 'logGroups[].{Name:logGroupName,RetentionDays:retentionInDays,StoredBytes:storedBytes}'
   ```

## Database backup and Point-In-Time Recovery (PITR)

`sonophile-db` runs in `eu-north-1` with **7-day automated backups** (`backup_retention_period = 7` in `infra/database.tf`). Backups are only trustworthy once a restore has been practised end to end. Repeat this restore drill every 3 months (and after any major PostgreSQL upgrade).

### Step-by-step PITR restore drill (safe, non-destructive)

1. **Check backup retention and latest restorable time:**

   ```sh
   export AWS_REGION=eu-north-1
   aws --no-cli-pager rds describe-db-instances \
     --db-instance-identifier sonophile-db \
     --query 'DBInstances[0].{RetentionDays:BackupRetentionPeriod,LatestRestorableTime:LatestRestorableTime,Status:DBInstanceStatus}'
   ```

2. **Restore to a temporary copy (`sonophile-db-restore-test`) without touching production:**

   ```sh
   DB_SG_ID=$(terraform -chdir=infra output -raw db_security_group_id)
   START_TS=$(date -u +%s)

   aws --no-cli-pager rds restore-db-instance-to-point-in-time \
     --source-db-instance-identifier sonophile-db \
     --target-db-instance-identifier sonophile-db-restore-test \
     --use-latest-restorable-time \
     --db-instance-class db.t4g.micro \
     --db-subnet-group-name sonophile-db-subnets \
     --vpc-security-group-ids "$DB_SG_ID" \
     --db-parameter-group-name sonophile-pg18 \
     --no-multi-az \
     --no-publicly-accessible \
     --no-deletion-protection

   aws rds wait db-instance-available \
     --db-instance-identifier sonophile-db-restore-test

   END_TS=$(date -u +%s)
   echo "Restore duration: $((END_TS - START_TS)) seconds"

   RESTORE_HOST=$(aws rds describe-db-instances \
     --db-instance-identifier sonophile-db-restore-test \
     --query 'DBInstances[0].Endpoint.Address' --output text)
   echo "Temporary restore endpoint: $RESTORE_HOST"
   ```

   _Note: the restored instance inherits `BackupRetentionPeriod = 7` from `sonophile-db`, so RDS takes an initial automated backup (~14 minutes) after restoring (~6 minutes) before reporting `available`._

3. **Verify row counts and one real attempt over TLS (`sslmode=verify-full`) from EC2 via Session Manager:**

   ```sh
   aws ssm start-session --region eu-north-1 \
     --target "$(terraform -chdir=infra output -raw ec2_instance_id)"
   ```

   Inside the EC2 Session Manager shell (download the CA bundle before running `docker run` so Docker mounts a file rather than creating an empty directory; replace `<PROD_HOST>`, `<RESTORE_HOST>` and enter `sonophile_app`'s password when prompted):

   ```sh
   curl --fail --silent --show-error --location \
     --output /tmp/rds-eu-north-1-bundle.pem \
     https://truststore.pki.rds.amazonaws.com/eu-north-1/eu-north-1-bundle.pem

   CHECK_SQL='
     SELECT
       (SELECT count(*) FROM "user") AS users,
       (SELECT count(*) FROM attempts) AS attempts,
       (SELECT count(*) FROM attempt_items) AS attempt_items;
     SELECT id, level_id, seed, key, fully_correct, answered_at
     FROM attempts
     ORDER BY answered_at DESC
     LIMIT 1;
   '

   echo "=== PRODUCTION (sonophile-db) ==="
   sudo docker run --rm -it \
     -v /tmp/rds-eu-north-1-bundle.pem:/rds-ca.pem:ro \
     postgres:18.7-alpine3.24@sha256:0115267ab5a509022df9319c77be365cef335adb71556c75f60f5360ee247e71 \
     psql "host=<PROD_HOST> port=5432 dbname=sonophile user=sonophile_app sslmode=verify-full sslrootcert=/rds-ca.pem" \
     -c "$CHECK_SQL"

   echo "=== RESTORED COPY (sonophile-db-restore-test) ==="
   sudo docker run --rm -it \
     -v /tmp/rds-eu-north-1-bundle.pem:/rds-ca.pem:ro \
     postgres:18.7-alpine3.24@sha256:0115267ab5a509022df9319c77be365cef335adb71556c75f60f5360ee247e71 \
     psql "host=<RESTORE_HOST> port=5432 dbname=sonophile user=sonophile_app sslmode=verify-full sslrootcert=/rds-ca.pem" \
     -c "$CHECK_SQL"

   rm -f /tmp/rds-eu-north-1-bundle.pem
   ```

   Confirm the row counts (`users`, `attempts`, `attempt_items`) and the inspected attempt match (allowing for any attempt written after `LatestRestorableTime`).

4. **Delete the temporary copy immediately so it stops billing:**

   ```sh
   aws --no-cli-pager rds delete-db-instance \
     --db-instance-identifier sonophile-db-restore-test \
     --skip-final-snapshot \
     --delete-automated-backups

   aws rds wait db-instance-deleted \
     --db-instance-identifier sonophile-db-restore-test
   ```

   _(Cost of a ~20-minute `db.t4g.micro` restore drill is under $0.01.)_

### Production disaster recovery (promoting a restored copy)

Only if production data is corrupted or lost:

1. Restore to `sonophile-db-recovered` at the exact timestamp before the incident (`--restore-time "YYYY-MM-DDTHH:MM:SSZ"`).
2. Verify the restored data as above, then either rename `sonophile-db` -> `sonophile-db-old` and `sonophile-db-recovered` -> `sonophile-db` (keeping the endpoint hostname unchanged) or update `/sonophile/prod/DATABASE_URL` and re-run the latest **Deploy** workflow run.
3. Update `infra/database.tf` and run `terraform -chdir=infra plan` to confirm state matches the promoted instance before deleting `sonophile-db-old`.

### Restore drill log

| Date (UTC) | Operator | Duration                                                                             | Row counts & attempt verified                                                                                                                     | Findings                                                                                                                                                                       | Next drill due |
| ---------- | -------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------- |
| 2026-12-06 | Luke     | `6m 24s` restore + restart (`22m 24s` total to `available` including initial backup) | Exact match over TLS (`sslmode=verify-full`): `1` user, `60` attempts, `60` attempt_items; latest attempt (`harmony-major-2`, `Ab major`) matched | Private VPC IP unreachable from laptop (confirmed `sonophile-db` SG isolation); inherited 7-day backup adds ~14m before `available`; temporary copy deleted cleanly afterwards | 2027-03-06     |
