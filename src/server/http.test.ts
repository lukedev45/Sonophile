import { describe, expect, it } from "vitest";
import {
  apiError,
  checkJsonContentType,
  checkOrigin,
  getClientIp,
  MAX_AUTH_BODY_BYTES,
  MAX_JSON_BODY_BYTES,
  readJsonBodyWithLimit,
  readRawBodyWithLimit,
} from "./http";

const SITE_ORIGIN = "https://sonophile.co.uk";

describe("apiError", () => {
  it("returns { error, message } with Cache-Control: no-store", async () => {
    const response = apiError(403, "invalid_origin", "Origin not allowed");
    expect(response.status).toBe(403);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({
      error: "invalid_origin",
      message: "Origin not allowed",
    });
  });
});

describe("checkOrigin", () => {
  it("allows matching Origin on POST and DELETE", () => {
    const request = new Request(`${SITE_ORIGIN}/api/attempts`, {
      method: "POST",
      headers: { Origin: SITE_ORIGIN },
    });
    expect(
      checkOrigin(request, SITE_ORIGIN, { requireOrigin: true }),
    ).toBeNull();
  });

  it("rejects missing or mismatched Origin when requireOrigin is true", async () => {
    const missing = new Request(`${SITE_ORIGIN}/api/attempts`, {
      method: "POST",
    });
    const missingRes = checkOrigin(missing, SITE_ORIGIN, {
      requireOrigin: true,
    });
    expect(missingRes?.status).toBe(403);
    expect(await missingRes?.json()).toMatchObject({ error: "invalid_origin" });

    const wrong = new Request(`${SITE_ORIGIN}/api/attempts`, {
      method: "POST",
      headers: { Origin: "https://evil.example" },
    });
    const wrongRes = checkOrigin(wrong, SITE_ORIGIN, { requireOrigin: true });
    expect(wrongRes?.status).toBe(403);
  });

  it("allows same-origin GET without an Origin header, and rejects cross-site GET", () => {
    const sameOriginGet = new Request(`${SITE_ORIGIN}/api/progress`, {
      method: "GET",
      headers: { "Sec-Fetch-Site": "same-origin" },
    });
    expect(
      checkOrigin(sameOriginGet, SITE_ORIGIN, { requireOrigin: false }),
    ).toBeNull();

    const crossOriginHeader = new Request(`${SITE_ORIGIN}/api/progress`, {
      method: "GET",
      headers: { Origin: "https://evil.example" },
    });
    expect(
      checkOrigin(crossOriginHeader, SITE_ORIGIN, { requireOrigin: false })
        ?.status,
    ).toBe(403);

    const crossSiteFetch = new Request(`${SITE_ORIGIN}/api/progress`, {
      method: "GET",
      headers: { "Sec-Fetch-Site": "cross-site" },
    });
    expect(
      checkOrigin(crossSiteFetch, SITE_ORIGIN, { requireOrigin: false })
        ?.status,
    ).toBe(403);
  });
});

describe("checkJsonContentType", () => {
  it("accepts application/json with or without charset", () => {
    for (const contentType of [
      "application/json",
      "application/json; charset=utf-8",
      "APPLICATION/JSON;charset=UTF-8",
    ]) {
      const request = new Request(`${SITE_ORIGIN}/api/attempts`, {
        method: "POST",
        headers: { "Content-Type": contentType },
      });
      expect(checkJsonContentType(request)).toBeNull();
    }
  });

  it("rejects missing or non-JSON content types with 415", async () => {
    const headerCases: HeadersInit[] = [
      {},
      { "Content-Type": "text/plain" },
      { "Content-Type": "application/x-www-form-urlencoded" },
    ];
    for (const headers of headerCases) {
      const request = new Request(`${SITE_ORIGIN}/api/attempts`, {
        method: "POST",
        headers,
      });
      const response = checkJsonContentType(request);
      expect(response?.status).toBe(415);
      expect(await response?.json()).toMatchObject({
        error: "unsupported_media_type",
      });
    }
  });
});

describe("readJsonBodyWithLimit", () => {
  it("parses valid JSON within the limit", async () => {
    const request = new Request(`${SITE_ORIGIN}/api/account`, {
      method: "DELETE",
      body: JSON.stringify({ confirmation: "DELETE" }),
      headers: { "Content-Type": "application/json" },
    });
    const parsed = await readJsonBodyWithLimit(request, MAX_JSON_BODY_BYTES);
    expect(parsed).toEqual({ ok: true, data: { confirmation: "DELETE" } });
  });

  it("rejects malformed JSON with 400", async () => {
    const request = new Request(`${SITE_ORIGIN}/api/account`, {
      method: "DELETE",
      body: "{not valid json",
      headers: { "Content-Type": "application/json" },
    });
    const parsed = await readJsonBodyWithLimit(request, MAX_JSON_BODY_BYTES);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.response.status).toBe(400);
      expect(await parsed.response.json()).toMatchObject({
        error: "invalid_request",
      });
    }
  });

  it("rejects bodies larger than maxBytes with 413 even when streamed without Content-Length", async () => {
    const chunk = new Uint8Array(64 * 1024).fill(97); // 64 KiB of 'a'
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        // 5 * 64 KiB = 320 KiB > 256 KiB
        for (let i = 0; i < 5; i += 1) {
          controller.enqueue(chunk);
        }
        controller.close();
      },
    });
    const request = new Request(`${SITE_ORIGIN}/api/attempts`, {
      method: "POST",
      body: stream,
      duplex: "half",
      headers: { "Content-Type": "application/json" },
    } as RequestInit);

    const parsed = await readJsonBodyWithLimit(request, MAX_JSON_BODY_BYTES);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.response.status).toBe(413);
      expect(await parsed.response.json()).toMatchObject({
        error: "payload_too_large",
      });
    }
  });
});

describe("readRawBodyWithLimit", () => {
  it("returns empty bytes for null body and rejects streamed bodies over MAX_AUTH_BODY_BYTES with 413", async () => {
    const empty = await readRawBodyWithLimit(
      new Request(`${SITE_ORIGIN}/api/auth/sign-out`, { method: "POST" }),
      MAX_AUTH_BODY_BYTES,
    );
    expect(empty.ok).toBe(true);
    if (empty.ok) {
      expect(empty.bytes.byteLength).toBe(0);
    }

    const chunk = new Uint8Array(40 * 1024).fill(98);
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(chunk);
        controller.enqueue(chunk); // 80 KiB > 64 KiB
        controller.close();
      },
    });
    const oversized = await readRawBodyWithLimit(
      new Request(`${SITE_ORIGIN}/api/auth/sign-in/magic-link`, {
        method: "POST",
        body: stream,
        duplex: "half",
      } as RequestInit),
      MAX_AUTH_BODY_BYTES,
    );
    expect(oversized.ok).toBe(false);
    if (!oversized.ok) {
      expect(oversized.response.status).toBe(413);
      expect(oversized.response.headers.get("cache-control")).toBe("no-store");
    }
  });
});

describe("getClientIp", () => {
  it("prefers CF-Connecting-IP over X-Forwarded-For", () => {
    const headers = new Headers({
      "CF-Connecting-IP": "198.51.100.7",
      "X-Forwarded-For": "203.0.113.1, 10.0.0.1",
    });
    expect(getClientIp(headers)).toBe("198.51.100.7");
  });

  it("falls back to first X-Forwarded-For hop or unknown", () => {
    expect(
      getClientIp(new Headers({ "X-Forwarded-For": "203.0.113.9, 10.0.0.2" })),
    ).toBe("203.0.113.9");
    expect(getClientIp(new Headers())).toBe("unknown");
  });
});
