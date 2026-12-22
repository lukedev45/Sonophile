import type { ErrorEvent } from "@sentry/nextjs";
import { describe, expect, it } from "vitest";
import { parseSentryDsn, scrubSentryEvent } from "./sentry-scrub";

describe("parseSentryDsn", () => {
  it("returns undefined when unset or blank", () => {
    expect(parseSentryDsn(undefined)).toBeUndefined();
    expect(parseSentryDsn("")).toBeUndefined();
    expect(parseSentryDsn("   ")).toBeUndefined();
  });

  it("accepts valid Sentry EU ingest DSNs", () => {
    const dsn = "https://abc123@o123456.ingest.de.sentry.io/4500000000000000";
    expect(parseSentryDsn(dsn)).toBe(dsn);
  });

  it("rejects non-EU Sentry DSNs and non-HTTPS URLs", () => {
    expect(() =>
      parseSentryDsn("https://abc123@o123456.ingest.us.sentry.io/123"),
    ).toThrow();
    expect(() =>
      parseSentryDsn("http://abc123@o123456.ingest.de.sentry.io/123"),
    ).toThrow();
    expect(() => parseSentryDsn("not-a-url")).toThrow();
  });
});

describe("scrubSentryEvent", () => {
  it("strips user, IP headers, cookies, auth headers, request payload and email strings", () => {
    const raw: ErrorEvent = {
      type: undefined,
      message: "Failed sign-in for alice@example.com",
      user: {
        id: "user-123",
        email: "alice@example.com",
        ip_address: "203.0.113.42",
      },
      request: {
        url: "https://sonophile.co.uk/api/auth/magic-link/verify?token=secret123",
        headers: {
          "user-agent": "Mozilla/5.0",
          cookie: "__Secure-better-auth.session_token=secret",
          Authorization: "Bearer secret",
          "CF-Connecting-IP": "203.0.113.42",
          "X-Forwarded-For": "203.0.113.42",
          "X-Real-IP": "203.0.113.42",
        },
        cookies: { session: "secret" },
        data: { email: "alice@example.com" },
        query_string: "token=secret123",
        env: { REMOTE_ADDR: "203.0.113.42" },
      },
      exception: {
        values: [
          {
            type: "Error",
            value: "Could not email bob@example.org",
          },
        ],
      },
      breadcrumbs: [
        {
          message: "Sent request for carol@example.net",
          data: { recipient: "carol@example.net", status: 500 },
        },
        {
          category: "navigation",
          data: {
            from: "/sign-in?next=%2Faccount#top",
            to: "https://sonophile.co.uk/api/auth/callback/google?code=oauth-secret&state=xyz#frag",
            url: "https://sonophile.co.uk/api/auth/magic-link/verify?token=ml-secret",
            detail: "https://sonophile.co.uk/practice?foo=bar",
          },
        },
      ],
    };

    const result = scrubSentryEvent(raw);

    expect(result.user).toBeUndefined();
    expect(result.message).toBe("Failed sign-in for [redacted-email]");
    expect(result.request?.cookies).toBeUndefined();
    expect(result.request?.data).toBeUndefined();
    expect(result.request?.query_string).toBeUndefined();
    expect(result.request?.env).toBeUndefined();
    expect(result.request?.url).toBe(
      "https://sonophile.co.uk/api/auth/magic-link/verify",
    );
    expect(result.request?.headers).toEqual({
      "user-agent": "Mozilla/5.0",
    });
    expect(result.exception?.values?.[0]?.value).toBe(
      "Could not email [redacted-email]",
    );
    expect(result.breadcrumbs?.[0]).toEqual({
      message: "Sent request for [redacted-email]",
      data: { recipient: "[redacted-email]", status: 500 },
    });
    expect(result.breadcrumbs?.[1]).toEqual({
      category: "navigation",
      data: {
        from: "/sign-in",
        to: "https://sonophile.co.uk/api/auth/callback/google",
        url: "https://sonophile.co.uk/api/auth/magic-link/verify",
        detail: "https://sonophile.co.uk/practice",
      },
    });
  });

  it("handles minimal events without request, exception or breadcrumbs", () => {
    const minimal: ErrorEvent = { type: undefined, message: "Plain failure" };
    expect(scrubSentryEvent(minimal)).toEqual({
      type: undefined,
      message: "Plain failure",
    });
  });
});
