import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";
import { CONTENT_SECURITY_POLICY, SECURITY_HEADERS } from "./security-headers";

describe("SECURITY_HEADERS", () => {
  it("sets strict CSP, HSTS and defense-in-depth headers", () => {
    const map = new Map(SECURITY_HEADERS.map((h) => [h.key, h.value]));

    expect(map.get("Content-Security-Policy")).toBe(CONTENT_SECURITY_POLICY);
    expect(CONTENT_SECURITY_POLICY).toContain("default-src 'self'");
    expect(CONTENT_SECURITY_POLICY).toContain("frame-ancestors 'none'");
    expect(CONTENT_SECURITY_POLICY).toContain("object-src 'none'");
    expect(CONTENT_SECURITY_POLICY).toContain("base-uri 'self'");
    expect(CONTENT_SECURITY_POLICY).toContain(
      "connect-src 'self' https://*.ingest.de.sentry.io",
    );
    expect(CONTENT_SECURITY_POLICY).toContain(
      "form-action 'self' https://accounts.google.com",
    );
    expect(map.get("Strict-Transport-Security")).toBe(
      "max-age=31536000; includeSubDomains",
    );
    expect(map.get("X-Content-Type-Options")).toBe("nosniff");
    expect(map.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(map.get("X-Frame-Options")).toBe("DENY");
    expect(map.get("Permissions-Policy")).toBe(
      "camera=(), microphone=(), geolocation=()",
    );
  });

  it("wires headers and disables X-Powered-By in next.config.ts", async () => {
    expect(nextConfig.poweredByHeader).toBe(false);
    expect(nextConfig.headers).toBeDefined();
    const rules = (await nextConfig.headers?.()) ?? [];
    const globalRule = rules.find((rule) => rule.source === "/(.*)");
    expect(globalRule?.headers).toEqual(SECURITY_HEADERS);
  });
});
