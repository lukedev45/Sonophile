import { describe, expect, it } from "vitest";
import { createRateLimiter, rateLimitResponse } from "./rate-limit";

describe("createRateLimiter", () => {
  it("allows up to max requests per window and returns retryAfterSeconds when exhausted", () => {
    const limiter = createRateLimiter({ windowMs: 60_000, max: 3 });

    expect(limiter.consume("user-1", 1_000)).toEqual({
      allowed: true,
      remaining: 2,
    });
    expect(limiter.consume("user-1", 2_000)).toEqual({
      allowed: true,
      remaining: 1,
    });
    expect(limiter.consume("user-1", 3_000)).toEqual({
      allowed: true,
      remaining: 0,
    });
    expect(limiter.consume("user-1", 15_500)).toEqual({
      allowed: false,
      retryAfterSeconds: 46,
    });
  });

  it("resets the bucket once the window elapses and isolates separate keys", () => {
    const limiter = createRateLimiter({ windowMs: 10_000, max: 1 });

    expect(limiter.consume("a", 0)).toEqual({ allowed: true, remaining: 0 });
    expect(limiter.consume("a", 5_000)).toEqual({
      allowed: false,
      retryAfterSeconds: 5,
    });
    expect(limiter.consume("b", 5_000)).toEqual({
      allowed: true,
      remaining: 0,
    });

    expect(limiter.consume("a", 10_000)).toEqual({
      allowed: true,
      remaining: 0,
    });
  });

  it("prunes expired entries and evicts oldest entries when maxEntries is reached", () => {
    const limiter = createRateLimiter({
      windowMs: 10_000,
      max: 1,
      maxEntries: 2,
    });

    expect(limiter.consume("k1", 0).allowed).toBe(true);
    expect(limiter.consume("k2", 5_000).allowed).toBe(true);

    // k1 is expired at t=11_000, so adding k3 prunes k1 and keeps k2 blocked.
    expect(limiter.consume("k3", 11_000).allowed).toBe(true);
    expect(limiter.consume("k2", 11_000).allowed).toBe(false);

    // Adding k4 when neither k2 nor k3 is expired evicts oldest (k2).
    expect(limiter.consume("k4", 12_000).allowed).toBe(true);
    expect(limiter.consume("k2", 12_000).allowed).toBe(true);
  });

  it("clears entries on reset()", () => {
    const limiter = createRateLimiter({ windowMs: 60_000, max: 1 });
    expect(limiter.consume("u1", 0).allowed).toBe(true);
    expect(limiter.consume("u1", 100).allowed).toBe(false);
    limiter.reset();
    expect(limiter.consume("u1", 100).allowed).toBe(true);
  });
});

describe("rateLimitResponse", () => {
  it("returns 429 JSON with Cache-Control: no-store and Retry-After >= 1", async () => {
    const response = rateLimitResponse(0);
    expect(response.status).toBe(429);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("retry-after")).toBe("1");
    expect(await response.json()).toEqual({
      error: "rate_limited",
      message: "Too many requests. Please try again later.",
    });

    const later = rateLimitResponse(42);
    expect(later.headers.get("retry-after")).toBe("42");
  });
});
