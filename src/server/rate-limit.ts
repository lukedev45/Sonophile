import "server-only";
import { NO_STORE_HEADERS } from "./http";

const DEFAULT_MAX_ENTRIES = 10_000;

export type RateLimiterOptions = Readonly<{
  windowMs: number;
  max: number;
  maxEntries?: number;
}>;

export type RateLimitDecision =
  | Readonly<{ allowed: true; remaining: number }>
  | Readonly<{ allowed: false; retryAfterSeconds: number }>;

export type RateLimiter = Readonly<{
  consume: (key: string, nowMs?: number) => RateLimitDecision;
  reset: () => void;
}>;

type BucketEntry = {
  windowStart: number;
  count: number;
};

/**
 * Creates a bounded in-memory fixed-window rate limiter suitable for a single
 * Node process (`t4g.micro`). Expired entries are pruned and oldest entries
 * are evicted when capacity is reached so memory cannot grow unbounded.
 */
export function createRateLimiter({
  windowMs,
  max,
  maxEntries = DEFAULT_MAX_ENTRIES,
}: RateLimiterOptions): RateLimiter {
  const entries = new Map<string, BucketEntry>();

  function pruneIfFull(nowMs: number): void {
    if (entries.size < maxEntries) return;
    for (const [key, entry] of entries) {
      if (nowMs - entry.windowStart >= windowMs) {
        entries.delete(key);
      }
    }
    while (entries.size >= maxEntries) {
      const oldestKey = entries.keys().next().value;
      if (oldestKey === undefined) break;
      entries.delete(oldestKey);
    }
  }

  return {
    consume(key, nowMs = Date.now()) {
      const existing = entries.get(key);
      if (existing === undefined || nowMs - existing.windowStart >= windowMs) {
        if (existing === undefined) {
          pruneIfFull(nowMs);
        }
        entries.set(key, { windowStart: nowMs, count: 1 });
        return { allowed: true, remaining: Math.max(0, max - 1) };
      }

      if (existing.count >= max) {
        const remainingMs = Math.max(
          0,
          windowMs - (nowMs - existing.windowStart),
        );
        const retryAfterSeconds = Math.max(1, Math.ceil(remainingMs / 1000));
        return { allowed: false, retryAfterSeconds };
      }

      existing.count += 1;
      return { allowed: true, remaining: Math.max(0, max - existing.count) };
    },

    reset() {
      entries.clear();
    },
  };
}

/** Builds a structured HTTP 429 response with `Cache-Control: no-store` and `Retry-After`. */
export function rateLimitResponse(retryAfterSeconds: number): Response {
  const retryAfter = String(Math.max(1, retryAfterSeconds));
  return Response.json(
    {
      error: "rate_limited",
      message: "Too many requests. Please try again later.",
    },
    {
      status: 429,
      headers: {
        ...NO_STORE_HEADERS,
        "Retry-After": retryAfter,
      },
    },
  );
}

/** Per-recipient cooldown preventing distributed IPs from flooding one inbox via SES. */
export const magicLinkEmailLimiter = createRateLimiter({
  windowMs: 15 * 60_000,
  max: 3,
});

/** Per-user rate limiter for `POST /api/attempts`. */
export const attemptsRateLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 60,
});

/** Per-user rate limiter for `GET /api/progress`. */
export const progressRateLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 120,
});

/** Per-user rate limiter for `GET /api/me/summary`. */
export const summaryRateLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 120,
});

/** Per-user rate limiter for `GET /api/me/review`. */
export const reviewRateLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 120,
});

/** Per-user rate limiter for `PUT /api/me/goal`. */
export const goalRateLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 30,
});

/** Per-user rate limiter for `GET /api/account/export`. */
export const accountExportRateLimiter = createRateLimiter({
  windowMs: 300_000,
  max: 5,
});

/** Per-user rate limiter for `DELETE /api/account`. */
export const accountDeleteRateLimiter = createRateLimiter({
  windowMs: 300_000,
  max: 5,
});

const ALL_LIMITERS: readonly RateLimiter[] = [
  magicLinkEmailLimiter,
  attemptsRateLimiter,
  progressRateLimiter,
  summaryRateLimiter,
  reviewRateLimiter,
  goalRateLimiter,
  accountExportRateLimiter,
  accountDeleteRateLimiter,
];

/** Clears all shared in-memory route rate limiters between test runs. */
export function resetServerRateLimitersForTests(): void {
  for (const limiter of ALL_LIMITERS) {
    limiter.reset();
  }
}
