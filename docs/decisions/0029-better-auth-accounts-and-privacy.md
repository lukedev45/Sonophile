# 0029. Use Better Auth with Google OAuth, SES magic links, strict cookies, `CF-Connecting-IP` rate limiting and zero-avatar storage

- **Status:** Accepted
- **Date:** 2026-12-02
- **Decided by:** Luke, approving the Phase 4 plan and `/privacy` contact address
- **Phase / brief:** Phase 4, PR 4 (sign-in and accounts)

## Context

Phase 4 adds optional user accounts so musicians can sync ear-training progress across devices while keeping guest mode unchanged. We need secure OAuth/magic-link sign-in, strict session cookies, per-IP abuse protection behind Cloudflare, immediate account deletion and data export, and a privacy notice live before the first user signs up.

## Decision

1. **Better Auth (`1.7.29`) with its PostgreSQL Prisma adapter:**
   - Uses the same PostgreSQL 18 database and Prisma 7 singleton (`getDb()`).
   - Migration `20261202204500_better_auth_and_user_fk` adds Better Auth's `user`, `session`, `account` and `verification` tables plus the `attempts.user_id -> user(id) ON DELETE CASCADE` foreign key.
   - ESLint blocks server `better-auth` imports outside `src/server/` while allowing `better-auth/react` and `better-auth/client/*` in client modules.
2. **Sign-in methods:**
   - **Google OAuth** (basic scopes `openid`, `email`, `profile` only; enabled when `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set).
   - **Email sign-in links** (`magicLink` plugin, 10-minute single-use expiry) delivered via `@aws-sdk/client-sesv2` (`3.1181.0`) in `eu-north-1`, using EC2 instance-role credentials via IMDSv2 hop limit 2 (ADR 0028). Feature-flagged on `SES_FROM_ADDRESS` so Google sign-in ships and works immediately even while SES production access is pending.
3. **Zero profile picture storage (enforced at three layers):**
   - Better Auth's Prisma adapter expects the nullable `image` column on `user`. We enforce `image = null` in Google's `mapProfileToUser`, in Better Auth's `databaseHooks.user.create.before` and `user.update.before`, and at the database level via `CHECK ("image" IS NULL)`.
4. **Sessions and cookies:**
   - 30-day expiry (`expiresIn: 2592000`), sliding renewal at most once per 24 hours (`updateAge: 86400`), `cookieCache` disabled so sign-out and account deletion take effect immediately on the next request.
   - `HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` (`__Secure-better-auth.session_token`) whenever `BETTER_AUTH_URL` uses `https://` (`http://localhost` omits `Secure` only for local dev and Playwright E2E).
   - `trustedOrigins` is pinned strictly to `new URL(BETTER_AUTH_URL).origin`, rejecting cross-origin auth requests with `403`.
   - Every auth and account response carries `Cache-Control: no-store`.
5. **Per-IP rate limiting via `CF-Connecting-IP`:**
   - `advanced.ipAddress.ipAddressHeaders: ["cf-connecting-ip", "x-forwarded-for"]`. In production behind Cloudflare, `CF-Connecting-IP` is always set by Cloudflare and cannot be spoofed because `sonophile-web` accepts TCP 443 solely from Cloudflare's IP ranges (ADR 0007).
   - In-memory rate limit (`storage: "memory"`): 60 requests / 60 s globally, 10 / 60 s on `/sign-in/*`, and 5 / 300 s on `/magic-link/*`. Memory storage fits our single EC2 instance without extra database tables or write amplification.
6. **Self-service privacy, export and deletion:**
   - `/privacy` ships statically in the same PR (contact `privacy@sonophile.co.uk`), linked from `/sign-in` and the global footer.
   - `/account` is server-guarded (`redirect("/sign-in")` when signed out) with `GET /api/account/export` (strictly scoped JSON download of that user's profile and attempts) and `DELETE /api/account` (requires matching `Origin`, `application/json`, and `{ "confirmation": "DELETE" }`; deletes the user, cascading sessions, accounts, attempts and attempt items, plus any verification tokens for that email, in one transaction).
   - The top header (`SiteHeader`) resolves session state client-side so all static/SSG pages (`/`, `/practice`, `/practice/[levelId]`, `/lab`, `/privacy`) and the Docker smoke test continue working with no database or auth secrets required.

## Alternatives considered

- **Rolling custom OAuth and magic-link crypto:** Unnecessary security risk compared to a maintained auth library with PKCE, state validation, CSRF origin checks and single-use token handling built in.
- **Database-backed rate limiting:** Adds extra table writes on every auth request and an extra schema migration for no benefit on a single EC2 instance; easy to switch to database or Redis storage if Sonophile ever scales horizontally.
- **Reading session in `RootLayout` on the server:** Would opt every route (including all 37 `/practice/[levelId]` pages and `/`) out of static generation and fail when `DATABASE_URL` is absent. Keeping `RootLayout` static while server-guarding `/account` and `/sign-in` gives the best of both worlds.

## Consequences

- **Good:** Optional accounts with Google and SES magic links, zero stored profile pictures, strict cookie and origin protections, immediate complete deletion, and zero regression to static builds or guest mode.
- **Costs / trade-offs:** In-memory rate-limit counters reset on container restart (acceptable on a single instance; Cloudflare sits in front for volumetric abuse). Adding `better-auth` and `@aws-sdk/client-sesv2` increases runtime dependency count (both pinned to exact versions).
- **Follow-up:** PR 5 adds `POST /api/attempts` and `GET /api/progress` authenticated via `getServerSession`; PR 6 adds client outbox syncing and guest import prompts; PR 7 adds Playwright account E2E tests.
