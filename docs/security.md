# Sonophile Security Review

Phase 6 security audit recorded on **5–6 December 2026** before making the repository public. Every code-level fix landed in its own focused PR linked below; AWS/Cloudflare runtime checks run by Luke in `eu-north-1` are recorded in the verification tables.

## Summary of findings and fixes

| Area                     | Status | Finding / evidence                                                                                                                                                                                                | Fix / follow-up                                                                                                                                                            |
| ------------------------ | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Production dependencies  | Pass   | `pnpm audit --prod` returned **0 vulnerabilities** (`2026-12-05`).                                                                                                                                                | Automated weekly updates added in PR #55 (`.github/dependabot.yml`).                                                                                                       |
| Dev-only dependencies    | Noted  | Full `pnpm audit` found 6 transitive dev-only advisories (`cross-spawn` on Windows in `@prisma/dev`, `effect` in `@prisma/config`, `minimatch` in `eslint-config-next`). Never bundled into runtime Docker image. | Tracked via Dependabot (PR #55) and upstream Prisma / ESLint updates.                                                                                                      |
| HTTP security headers    | Fixed  | `Content-Security-Policy`, `Strict-Transport-Security` and `poweredByHeader: false` were absent in `next.config.ts`.                                                                                              | Fixed in PR #55 (static CSP Option A, HSTS, `poweredByHeader: false`, ADR 0039, unit + Playwright E2E checks); verified live on `https://sonophile.co.uk/` (`2026-12-05`). |
| `/api/auth/[...all]` cap | Fixed  | Custom API routes enforced 256 KiB streaming limits, while `/api/auth/[...all]` forwarded `POST` bodies without a size cap.                                                                                       | Fixed in PR #56 (64 KiB streaming `readRawBodyWithLimit` + unit & integration tests).                                                                                      |
| Git history secret scan  | Pass   | `ghcr.io/gitleaks/gitleaks:v8.30.1 git --log-opts="--all" --redact` scanned 266 commits (`~2.86 MB`, `2026-12-06`): **no leaks found**.                                                                           | Re-verified immediately before flipping repository visibility to Public.                                                                                                   |
| IAM Access Analyzer      | Pass   | `aws accessanalyzer validate-policy` (`2026-12-05`, `eu-north-1`) returned **0 findings (`[]`)** across all 5 inline identity policies and both assume-role trust policies.                                       | No findings to remediate.                                                                                                                                                  |
| ECR image scan findings  | Fixed  | Initial `SCAN_ON_PUSH` (`2026-12-05T15:43:32Z`) found **1 CRITICAL** (`CVE-2026-4738` `zlib`), **10 HIGH** (`openssl`, `busybox`), **2 MEDIUM**, **1 UNDEFINED** in Alpine 3.24 base packages.                    | Fixed in PR #61 (`RUN apk upgrade --no-cache` in `runtime` stage); re-scan of deployed `ddd6d68` (`2026-12-05T23:37:41Z`) returned **0 findings (`{}`)**.                  |
| Cloudflare edge & OAuth  | Pass   | Cloudflare SSL/TLS (`Full (strict)`, Always Use HTTPS, TLS 1.2+, HSTS), Free Managed Ruleset, and end-to-end Google OAuth sign-in on `https://sonophile.co.uk/sign-in` confirmed by Luke (`2026-12-06`).          | All edge and authentication checks passed.                                                                                                                                 |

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
- **Live verification (`2026-12-05T23:54:57Z`):** `curl -sI https://sonophile.co.uk/` confirmed every header above in production with `X-Powered-By` absent and `x-nextjs-prerender: 1` preserved.

---

## 5. Git history secret scan (`gitleaks`)

Run on **6 December 2026** across all commits and refs:

```sh
docker run --rm --user 1000:1000 \
  -v "$PWD:/repo:ro" \
  ghcr.io/gitleaks/gitleaks:v8.30.1 \
  git --log-opts="--all" --redact /repo
```

Result:

- `266 commits scanned (~2.86 MB) in 619ms — no leaks found`
- Confirmed `RDS_PostgreSQL_Pass.txt`, `infra/backend.hcl` and `infra/terraform.tfvars` have never been committed to git history.

---

## 6. Container and ECR image security

Verified in `Dockerfile` and `deploy/compose.yaml`:

- Multi-stage Alpine build (`node:26.13.1-alpine3.24` pinned by SHA-256 digest); `runtime` runs `apk upgrade --no-cache` (PR #61) to pick up Alpine 3.24 OS security patches while keeping Node and all npm dependencies strictly pinned; dev dependencies, TypeScript, Vitest, Playwright and source files are excluded from the runtime stage.
- Runtime runs as unprivileged `USER node` (uid 1000) with root-owned application files (enforced by CI `docker` and deploy smoke tests).
- `app` publishes no host ports; `/etc/sonophile/app.env` is `0600` root-only; PostgreSQL connections enforce `rejectUnauthorized: true` against `/app/certs/rds-eu-north-1-bundle.pem`.
- `caddy` is pinned by digest (`caddy:2.11.9-alpine@sha256:...`) with read-only mounts for `Caddyfile` and Origin Certificate.

**Live AWS check (`eu-north-1`, run by Luke on `2026-12-05`):**

```sh
LATEST_TAG=$(aws ecr describe-images --region eu-north-1 \
  --repository-name sonophile \
  --query 'sort_by(imageDetails,&imagePushedAt)[-1].imageTags[0]' --output text)

aws --no-cli-pager ecr describe-image-scan-findings --region eu-north-1 \
  --repository-name sonophile \
  --image-id "imageTag=${LATEST_TAG}" \
  --query 'imageScanFindings.{Status:findingSeverityCounts,CompletedAt:imageScanCompletedAt}'
```

- **Before PR #61 (`2026-12-05T15:43:32Z`, tag `98dfe63`):** `1 CRITICAL` (`CVE-2026-4738`, `zlib 1.3.2-r1`), `10 HIGH` (9 in `openssl 3.5.9-r0`, 1 `CVE-2026-140044` in `busybox 1.37.0-r31`), `2 MEDIUM` (`openssl 3.5.9-r0`), `1 UNDEFINED` (`openssl 3.5.9-r0`).
- **Fix (PR #61):** Added `RUN apk upgrade --no-cache` in `Dockerfile`'s `runtime` stage (`zlib 1.4-r0`, `libcrypto3`/`libssl3 3.5.10-r0`, `busybox 1.37.0-r32`).
- **After PR #61 (`2026-12-05T23:37:41Z`, tag `ddd6d6872421f657a32f93e80c0726a0d406cf99`):** `Status: {}` (**0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW, 0 UNDEFINED**).

---

## 7. IAM least-privilege & Access Analyzer validation

All IAM roles and inline policies live in `infra/iam.tf` (`sonophile-instance` trust + `ecr-pull`, `ssm-prod-params`, `ses-send-email`, `cloudwatch-logs`; `sonophile-codebuild-deploy` trust with `aws:SourceAccount`/`aws:SourceArn` + `deploy`).

**Live AWS check (`eu-north-1`, run by Luke on `2026-12-05` after applying PR #53):**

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

- **Result (`2026-12-05`):** **`[]` (0 `ERROR`, 0 `SECURITY_WARNING`, 0 `WARNING`, 0 `SUGGESTION`)** across all 5 inline identity policies (`ecr-pull`, `ssm-prod-params`, `ses-send-email`, `cloudwatch-logs`, `deploy`) and both assume-role trust policies (`sonophile-instance`, `sonophile-codebuild-deploy`).

---

## 8. Cloudflare edge configuration & Google OAuth

**Verification status (confirmed by Luke on `2026-12-06`):**

- [x] **Cloudflare SSL/TLS:** mode **Full (strict)**, **Always Use HTTPS** ON, Minimum TLS Version **1.2**, HSTS enabled.
- [x] **Cloudflare WAF:** Cloudflare Free Managed Ruleset active (`sonophile-web` SG in `infra/compute.tf` restricts TCP 443 solely to Cloudflare's 15 IPv4 ranges and port 22 is closed; RDS private VPC isolation was also confirmed live during the 2026-12-06 restore drill).
- [x] **Google OAuth production credentials & deploy:** OAuth 2.0 Web Client created (`https://sonophile.co.uk` / `https://sonophile.co.uk/api/auth/callback/google`), stored out of band in `/sonophile/prod/GOOGLE_CLIENT_ID` and `/sonophile/prod/GOOGLE_CLIENT_SECRET`, deployed in `ddd6d68` (`2026-12-05`); `"Continue with Google"` confirmed live on `https://sonophile.co.uk/sign-in`.
- [x] **Google OAuth end-to-end sign-in check:** signing in with Google verified end to end on `https://sonophile.co.uk/sign-in` (with `user.image` forced `NULL` by Better Auth hooks + SQL `CHECK` constraint).

---

## 9. Follow-up hardening (`2026-12-22`)

A second audit identified and fixed the following medium- and low-priority items:

- **Magic-link rate-limit ordering & per-email cooldown:** moved `"/sign-in/magic-link": { window: 300, max: 5 }` ahead of `"/sign-in/*"` in `src/server/auth.ts` (previously `"/sign-in/*"` matched first and allowed 10/min), and added a per-recipient email limiter (`3 / 15 min`) in `handleAuthRequest()` so distributed IPs cannot flood one inbox via SES.
- **Hashed magic-link tokens & encrypted OAuth tokens at rest:** enabled `storeToken: "hashed"` on Better Auth's `magicLink` plugin and `account: { encryptOAuthTokens: true }` in `src/server/auth.ts` (backwards-compatible with existing plaintext rows via Better Auth's `isLikelyEncrypted` check).
- **32-bit integer bounds & batched attempt ingestion:** capped `countSchema`, `generatorVersion`, and `scalePosition` in `src/progress/schema.ts` to PostgreSQL `INT4` bounds (`±2,147,483,647`) so oversized integers return HTTP `400` rather than `500`, and refactored `POST /api/attempts` (`src/server/attempts.ts`) to use batched `findMany` + `createManyAndReturn` / `createMany` inside one transaction.
- **Per-user API rate limiting:** added bounded in-memory per-user rate limiters (`src/server/rate-limit.ts`) returning HTTP `429` with `Retry-After` and `Cache-Control: no-store` across `/api/attempts`, `/api/progress`, `/api/me/summary`, `/api/me/review`, `/api/me/goal`, `/api/account/export`, and `/api/account`.
- **Expired auth row cleanup & exact verification deletion:** added throttled background deletion of expired `session` and `verification` rows (`src/server/cleanup.ts`, matching `/privacy`), and tightened `deleteUserAccount()` (`src/server/account.ts`) to match `"email":${JSON.stringify(user.email)}` rather than a raw substring.
- **Sentry breadcrumb URL scrubbing:** extracted `scrubUrl()` in `src/lib/sentry-scrub.ts` so query strings and fragments (`?token=`, `?code=`, `#...`) are stripped from URL-like breadcrumb fields as well as `request.url`.
- **Supply-chain & Dependabot coverage:** pinned `mysql2: "3.27.0"` override in `pnpm-workspace.yaml` to clear `GHSA-f763-mv98-7rv9` (bringing `pnpm audit --prod` back to **0 vulnerabilities**; unused at runtime since Sonophile uses PostgreSQL) and added `directory: "/deploy"` to `.github/dependabot.yml` so `caddy` in `deploy/compose.yaml` receives automated update PRs.
