import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AUTH_CLEANUP_INTERVAL_MS,
  maybePruneExpiredAuthRows,
  resetCleanupForTests,
} from "./cleanup";

afterEach(() => {
  resetCleanupForTests();
  vi.restoreAllMocks();
});

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

describe("maybePruneExpiredAuthRows", () => {
  it("runs at most once per AUTH_CLEANUP_INTERVAL_MS and runs again afterwards", async () => {
    const prune = vi.fn(async () => ({ sessions: 1, verifications: 2 }));
    const t0 = new Date("2026-12-22T10:00:00.000Z");

    maybePruneExpiredAuthRows({ now: t0, prune });
    await flushMicrotasks();
    expect(prune).toHaveBeenCalledTimes(1);
    expect(prune).toHaveBeenCalledWith(t0);

    maybePruneExpiredAuthRows({
      now: new Date(t0.getTime() + AUTH_CLEANUP_INTERVAL_MS - 1),
      prune,
    });
    await flushMicrotasks();
    expect(prune).toHaveBeenCalledTimes(1);

    const t1 = new Date(t0.getTime() + AUTH_CLEANUP_INTERVAL_MS);
    maybePruneExpiredAuthRows({ now: t1, prune });
    await flushMicrotasks();
    expect(prune).toHaveBeenCalledTimes(2);
    expect(prune).toHaveBeenLastCalledWith(t1);
  });

  it("does not overlap in-flight cleanups", async () => {
    let resolveFirst: (() => void) | undefined;
    const firstRun = new Promise<void>((resolve) => {
      resolveFirst = resolve;
    });
    const prune = vi.fn(() => firstRun);

    const t0 = new Date("2026-12-22T10:00:00.000Z");
    maybePruneExpiredAuthRows({ now: t0, prune });
    maybePruneExpiredAuthRows({
      now: new Date(t0.getTime() + AUTH_CLEANUP_INTERVAL_MS * 2),
      prune,
    });
    expect(prune).toHaveBeenCalledTimes(1);

    resolveFirst?.();
    await flushMicrotasks();

    maybePruneExpiredAuthRows({
      now: new Date(t0.getTime() + AUTH_CLEANUP_INTERVAL_MS * 2),
      prune,
    });
    await flushMicrotasks();
    expect(prune).toHaveBeenCalledTimes(2);
  });

  it("swallows and logs cleanup errors without throwing", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const prune = vi.fn(async () => {
      throw new Error("db unavailable");
    });

    const t0 = new Date("2026-12-22T10:00:00.000Z");
    expect(() => maybePruneExpiredAuthRows({ now: t0, prune })).not.toThrow();
    await flushMicrotasks();
    expect(errorSpy).toHaveBeenCalledTimes(1);

    // Next interval can still run because inFlight was cleared in finally.
    maybePruneExpiredAuthRows({
      now: new Date(t0.getTime() + AUTH_CLEANUP_INTERVAL_MS),
      prune,
    });
    await flushMicrotasks();
    expect(prune).toHaveBeenCalledTimes(2);
  });
});
