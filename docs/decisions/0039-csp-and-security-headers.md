# 0039. Static Content-Security-Policy, HSTS, poweredByHeader and Dependabot

- **Status:** Accepted
- **Date:** 2026-12-05
- **Decided by:** Luke, approving the Phase 6 plan (Option A)
- **Phase / brief:** Phase 6, PR 9 (Security review and fixes)

## Context

`next.config.ts` already sent `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `X-Frame-Options: DENY` and `Permissions-Policy`, but lacked `Content-Security-Policy`, `Strict-Transport-Security` and `poweredByHeader: false` (emitting `X-Powered-By: Next.js`). Meanwhile, Sonophile pre-renders 58 routes statically/SSG (`/`, `/practice`, `/practice/[levelId]`, `/practice/review/[skillId]`, `/stats`, `/privacy`, `/lab`), and keeping those routes static avoids per-request SSR latency and database load (decision 0029).

## Decision

- **Static `Content-Security-Policy` in `next.config.ts` (Option A):**
  - `default-src 'self'`
  - `script-src 'self' 'unsafe-inline'` (permits Next.js's static inline hydration scripts without forcing dynamic SSR on all 58 routes)
  - `style-src 'self' 'unsafe-inline'`
  - `img-src 'self' data:`
  - `font-src 'self'`
  - `media-src 'self' blob:` (Salamander piano MP3 samples and Web Audio decoding)
  - `connect-src 'self' https://*.ingest.de.sentry.io` (same-origin APIs + Sentry EU ingest)
  - `worker-src 'self' blob:`
  - `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`
  - `form-action 'self' https://accounts.google.com`
- **HSTS & server fingerprint removal:** add `Strict-Transport-Security: max-age=31536000; includeSubDomains` and set `poweredByHeader: false` in `next.config.ts`. Keep the header definitions in `src/lib/security-headers.ts` with unit tests in `src/lib/security-headers.test.ts`.
- **Automated dependency updates:** add `.github/dependabot.yml` covering `npm` (pnpm, grouped minor/patch), `github-actions`, `docker` and `terraform` (`/infra`) weekly.

## Alternatives considered

- **Per-request nonce CSP via Next.js `proxy.ts` (Option B):** eliminates `'unsafe-inline'` from `script-src`, but forces dynamic SSR on every page, losing static prerendering across all 58 routes on a single `t4g.micro`. Sonophile does not render arbitrary user HTML (all inputs are Zod-parsed enums/UUIDs, React escapes all text, and the only `dangerouslySetInnerHTML` added later in PR #65 is the static constant `THEME_INIT_SCRIPT` with zero user input), making static CSP the better trade-off here.
- **Adding `upgrade-insecure-requests` to CSP:** breaks local HTTP Playwright E2E runs against `http://localhost:3100`; HTTPS upgrades in production are already enforced by Cloudflare **Always Use HTTPS** plus `Strict-Transport-Security`.

## Consequences

- All 58 static/SSG pages remain pre-rendered with zero runtime SSR overhead.
- External script loading, clickjacking (`frame-ancestors 'none'`), object injection and unexpected third-party network connections are blocked at the browser.
- Any future third-party script or API host must be explicitly allowlisted in `src/lib/security-headers.ts` (and tested).
