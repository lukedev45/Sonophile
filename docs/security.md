# Sonophile Security Review

Phase 6 security audit recorded on **5 December 2026** before making the repository public. Every code-level fix lands in its own focused PR linked below; AWS/Cloudflare runtime checks run by Luke in `eu-north-1` are recorded in the verification tables.

## Summary of findings and fixes

| Area                     | Status      | Finding / evidence                                                                                                                                                                                                | Fix / follow-up                                                                                                |
| ------------------------ | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Production dependencies  | Pass        | `pnpm audit --prod` returned **0 vulnerabilities** (`2026-12-05`).                                                                                                                                                | Automated weekly updates added in PR #55 (`.github/dependabot.yml`).                                           |
| Dev-only dependencies    | Noted       | Full `pnpm audit` found 6 transitive dev-only advisories (`cross-spawn` on Windows in `@prisma/dev`, `effect` in `@prisma/config`, `minimatch` in `eslint-config-next`). Never bundled into runtime Docker image. | Tracked via Dependabot (PR #55) and upstream Prisma / ESLint updates.                                          |
| HTTP security headers    | Fixed       | `Content-Security-Policy`, `Strict-Transport-Security` and `poweredByHeader: false` were absent in `next.config.ts`.                                                                                              | Fixed in PR #55 (static CSP Option A, HSTS, `poweredByHeader: false`, ADR 0039, unit + Playwright E2E checks). |
| `/api/auth/[...all]` cap | Fixed       | Custom API routes enforced 256 KiB streaming limits, while `/api/auth/[...all]` forwarded `POST` bodies without a size cap.                                                                                       | Fixed in PR #56 (64 KiB streaming `readRawBodyWithLimit` + unit & integration tests).                          |
| Git history secret scan  | Pass        | `ghcr.io/gitleaks/gitleaks:v8.30.1 git --log-opts="--all" --redact` scanned 245 commits (2.63 MB): **no leaks found**.                                                                                            | Re-run once immediately before flipping repository visibility to Public.                                       |
| IAM Access Analyzer      | Pending AWS | Terraform policies audited in HCL; awaiting Luke's live `aws accessanalyzer validate-policy` run.                                                                                                                 | Run commands below and record results before marking PR ready.                                                 |
| ECR image scan findings  | Pending AWS | Registry `SCAN_ON_PUSH` is enabled (`infra/deploy.tf`); awaiting Luke's `aws ecr describe-image-scan-findings` check.                                                                                             | Run command below and record findings before marking PR ready.                                                 |
| Cloudflare edge & OAuth  | Pending     | Checklist below to confirm Full (strict), Always Use HTTPS, TLS 1.2+, HSTS, Free Managed Ruleset and Google OAuth setup.                                                                                          | Verify in Cloudflare & Google Cloud consoles and tick below.                                                   |

---

## 1. Dependencies (`pnpm audit` & Dependabot)

Commands run on `2026-12-05`:

- `pnpm audit --prod` → **No known vulnerabilities found** (exit 0).
- `pnpm audit` → **6 dev-only transitive advisories** (1 critical, 3 high, 2 moderate):
  - `cross-spawn` (`>=7.0.0 <7.1.1`, `GHSA-ghv9-86vm-4v8m`, `GHSA-m6qr-m48x-3xhh`, `GHSA-w3gc-668g-rf8f`): Windows batch-file spawning inside `prisma` CLI / `@prisma/dev` (`foreground-child`). Production runtime is Linux (`node:26.13.1-alpine3.24`) and the multi-stage `Dockerfile` excludes devDependencies from the runtime image.
  - `effect` (`<=3.22.0`, `GHSA-7589-6fvf-x4pw`): ReDoS in `@prisma/config` schema regex compilation (build/CLI only, never exposed to untrusted input).
  - `minimatch` (`>=7.0.0 <=11.0.7`, `GHSA-g3hv-75wg-m249`, `GHSA-c859-jr93-m5j4`): ESLint dev dependency under `eslint-config-next` -> `@typescript-eslint/typescript-estree`.
- **Automated updates:** `.github/dependabot.yml` (PR #55) monitors `npm` (pnpm, grouped minor/patch), `github-actions`, `docker` and `terraform` (`/infra`) weekly.
- **Supply-chain hygiene:** all `package.json` dependencies, `Dockerfile` base image, `deploy/compose.yaml` Caddy image, `compose.yaml` PostgreSQL image, Terraform version/provider and GitHub Actions (`@<40-char-sha>`) are pinned exactly; `pnpm-workspace.yaml` blocks dependency install scripts except `@prisma/engines`.

---

## 2. Authentication and sessions (`src/server/auth.ts`)

Verified against `src/server/auth.ts` and `src/server/auth.integration.test.ts`:

- **Session cookies:** `__Secure-better-auth.session_token` over HTTPS (`useSecureCookies`), `HttpOnly`, `Secure`, `SameSite=Lax`, `path: "/"`, 30-day expiry with 24-hour `updateAge`, and `cookieCache.enabled: false` (every session check hits PostgreSQL so sign-out and account deletion take effect immediately).
- **Origin & CSRF:** `trustedOrigins: [siteOrigin]`; `handleAuthRequest()` requires exact `Origin` match on all non-GET/HEAD requests and rejects mismatched `Origin` on `GET` while permitting top-level OAuth / magic-link email callbacks.
- **Rate limiting:** Better Auth uses `CF-Connecting-IP` (trusted because `sonophile-web` SG accepts TCP 443 solely from Cloudflare IPv4 ranges) with 60 req/60s global, 10 req/60s on `/sign-in/*`, and 5 req/300s on `/magic-link/*`.
- **Body size limit:** PR #56 adds a 64 KiB streaming body cap (`MAX_AUTH_BODY_BYTES`) to `handleAuthRequest()` so unauthenticated `POST /api/auth/*` cannot accept unbounded payloads.
- **Zero-avatar privacy guard:** `image: null` enforced in Google `mapProfileToUser` and Better Auth `databaseHooks` (`user.create.before`, `user.update.before`).
- **Account deletion:** `deleteUserAccount()` (`src/server/account.ts`) deletes verification rows and cascades user/session/account/attempts/attempt_items inside one database transaction, clearing both `better-auth.session_token` and `__Secure-better-auth.session_token`.
- **No caching of auth/personal data:** every auth and personal-data API response sets `Cache-Control: no-store`.

---

## 3. API route input validation & CSRF audit

Every route under `src/app/api/**/route.ts`:

| Route                 | Methods    | Auth required | Origin / CSRF check                              | Content-Type & size cap               | Input validation                                                        | Caching    |
| --------------------- | ---------- | ------------- | ------------------------------------------------ | ------------------------------------- | ----------------------------------------------------------------------- | ---------- |
| `/api/health`         | `GET`      | Public        | N/A (health probe)                               | N/A                                   | Zod `COMMIT_SHA`; hides 500 details                                     | `no-store` |
| `/api/auth/[...all]`  | `GET,POST` | Handled       | Strict `Origin` on POST; mismatch blocked on GET | 64 KiB streaming cap (PR #56)         | Better Auth + Zod env (`src/server/env.ts`)                             | `no-store` |
| `/api/attempts`       | `POST`     | Session (401) | `checkOrigin(requireOrigin: true)`               | `application/json`, 256 KiB streaming | Strict Zod (`1..100` attempts), server `recheckAnswers`, UUID isolation | `no-store` |
| `/api/progress`       | `GET`      | Session (401) | `checkOrigin(requireOrigin: false)`              | N/A                                   | Scoped to `session.user.id`                                             | `no-store` |
| `/api/me/summary`     | `GET`      | Session (401) | `checkOrigin(requireOrigin: false)`              | N/A                                   | `isValidTimeZone` (<=100 chars), `z.uuidv4()` `sessionId`               | `no-store` |
| `/api/me/review`      | `GET`      | Session (401) | `checkOrigin(requireOrigin: false)`              | N/A                                   | Zod `skillId`, `seed` (`0..MAX_SEED`), `isValidTimeZone`                | `no-store` |
| `/api/me/goal`        | `PUT`      | Session (401) | `checkOrigin(requireOrigin: true)`               | `application/json`, 256 KiB streaming | Strict Zod (`dailyGoal: 1 \| 2 \| 3`, optional `timeZone`)              | `no-store` |
| `/api/account/export` | `GET`      | Session (401) | `checkOrigin(requireOrigin: false)`              | N/A                                   | Excludes tokens/secrets/`image`; `Content-Disposition: attachment`      | `no-store` |
| `/api/account`        | `DELETE`   | Session (401) | `checkOrigin(requireOrigin: true)`               | `application/json`, 256 KiB streaming | Strict Zod (`{ confirmation: "DELETE" }`)                               | `no-store` |

Noted minor observation (low risk, accepted for v1): custom authenticated API routes (`/api/attempts`, `/api/me/*`) rely on session authentication and Cloudflare edge rate limiting rather than an in-app rate limiter; `src/server/account.ts:123` uses `{ value: { contains: user.email } }` when clearing Better Auth verification rows on account deletion.

---

## 4. HTTP security headers (PR #55, ADR 0039)

Verified by `src/lib/security-headers.test.ts` and `e2e/security-headers.spec.ts`:

- `Content-Security-Policy`: `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; media-src 'self' blob:; connect-src 'self' https://*.ingest.de.sentry.io; worker-src 'self' blob:; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self' https://accounts.google.com`
- `Strict-Transport-Security`: `max-age=31536000; includeSubDomains`
- `X-Content-Type-Options`: `nosniff`
- `Referrer-Policy`: `strict-origin-when-cross-origin`
- `X-Frame-Options`: `DENY`
- `Permissions-Policy`: `camera=(), microphone=(), geolocation=()`
- `X-Powered-By`: removed (`poweredByHeader: false` in `next.config.ts`)

---

## 5. Git history secret scan (`gitleaks`)

Run on **5 December 2026** across all commits and refs:

```sh
docker run --rm --user 1000:1000 \
  -v "$PWD:/repo:ro" \
  ghcr.io/gitleaks/gitleaks:v8.30.1 \
  git --log-opts="--all" --redact /repo
```

Result:

- `245 commits scanned (~2.63 MB) in 2.9s — no leaks found`
- Confirmed `RDS_PostgreSQL_Pass.txt`, `infra/backend.hcl` and `infra/terraform.tfvars` have never been committed to git history.

---

## 6. Container and ECR image security

Verified in `Dockerfile` and `deploy/compose.yaml`:

- Multi-stage Alpine build (`node:26.13.1-alpine3.24` pinned by SHA-256 digest); dev dependencies, TypeScript, Vitest, Playwright and source files are excluded from the runtime stage.
- Runtime runs as unprivileged `USER node` (uid 1000) with root-owned application files (enforced by CI `docker` and deploy smoke tests).
- `app` publishes no host ports; `/etc/sonophile/app.env` is `0600` root-only; PostgreSQL connections enforce `rejectUnauthorized: true` against `/app/certs/rds-eu-north-1-bundle.pem`.
- `caddy` is pinned by digest (`caddy:2.11.9-alpine@sha256:...`) with read-only mounts for `Caddyfile` and Origin Certificate.

**Pending live AWS check (Luke to run in `eu-north-1`):**

```sh
LATEST_TAG=$(aws ecr describe-images --region eu-north-1 \
  --repository-name sonophile \
  --query 'sort_by(imageDetails,&imagePushedAt)[-1].imageTags[0]' --output text)

aws --no-cli-pager ecr describe-image-scan-findings --region eu-north-1 \
  --repository-name sonophile \
  --image-id "imageTag=${LATEST_TAG}" \
  --query 'imageScanFindings.{Status:findingSeverityCounts,CompletedAt:imageScanCompletedAt}'
```

- Result: _Pending Luke's live check._

---

## 7. IAM least-privilege & Access Analyzer validation

All IAM roles and inline policies live in `infra/iam.tf` (`sonophile-instance` trust + `ecr-pull`, `ssm-prod-params`, `ses-send-email`, `cloudwatch-logs`; `sonophile-codebuild-deploy` trust with `aws:SourceAccount`/`aws:SourceArn` + `deploy`).

**Pending live AWS check (Luke to run in `eu-north-1` after applying PR 5):**

```sh
for pair in \
  "sonophile-instance:ecr-pull" \
  "sonophile-instance:ssm-prod-params" \
  "sonophile-instance:ses-send-email" \
  "sonophile-instance:cloudwatch-logs" \
  "sonophile-codebuild-deploy:deploy"; do
  role="${pair%%:*}"
  policy="${pair##*:}"
  echo "=== $pair ==="
  doc=$(aws iam get-role-policy --role-name "$role" --policy-name "$policy" --query 'PolicyDocument' --output json)
  aws --no-cli-pager accessanalyzer validate-policy --region eu-north-1 \
    --policy-type IDENTITY_POLICY \
    --policy-document "$doc" \
    --query 'findings[].{Type:findingType,Issue:issueCode,Details:findingDetails}'
done

for role in sonophile-instance sonophile-codebuild-deploy; do
  echo "=== trust:$role ==="
  doc=$(aws iam get-role --role-name "$role" --query 'Role.AssumeRolePolicyDocument' --output json)
  aws --no-cli-pager accessanalyzer validate-policy --region eu-north-1 \
    --policy-type RESOURCE_POLICY \
    --validate-policy-resource-type AWS::IAM::AssumeRolePolicyDocument \
    --policy-document "$doc" \
    --query 'findings[].{Type:findingType,Issue:issueCode,Details:findingDetails}'
done
```

- Result: _Pending Luke's live check (fix any `ERROR` or `SECURITY_WARNING` findings in a dedicated Terraform PR)._

---

## 8. Cloudflare edge configuration & Google OAuth

**Pending verification by Luke:**

- [ ] **Cloudflare SSL/TLS:** mode **Full (strict)**, **Always Use HTTPS** ON, Minimum TLS Version **1.2**, HSTS enabled.
- [ ] **Cloudflare WAF:** Cloudflare Free Managed Ruleset active; `sonophile-web` SG (`infra/compute.tf`) restricts TCP 443 solely to Cloudflare's 15 IPv4 ranges and port 22 is closed.
- [ ] **Google OAuth production enablement (Luke's Phase 6 choice):**
  1. In Google Cloud Console → **APIs & Services → Credentials**, create an OAuth 2.0 Web Client with authorized origin `https://sonophile.co.uk` and redirect URI `https://sonophile.co.uk/api/auth/callback/google`.
  2. Store both values out of band in Parameter Store (`eu-north-1`):
     ```sh
     aws ssm put-parameter --region eu-north-1 --name /sonophile/prod/GOOGLE_CLIENT_ID --type SecureString --value "<CLIENT_ID>" --overwrite
     aws ssm put-parameter --region eu-north-1 --name /sonophile/prod/GOOGLE_CLIENT_SECRET --type SecureString --value "<CLIENT_SECRET>" --overwrite
     ```
  3. Re-run the latest **Deploy** workflow run in GitHub Actions and verify Google sign-in end to end on `https://sonophile.co.uk/sign-in` (and confirm `image` stays `NULL` in PostgreSQL).
