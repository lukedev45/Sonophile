import { describe, expect, it } from "vitest";
import { MAX_SEED } from "@/theory";
import { sessionSeed, TEST_SESSION_SEED, testModeFrom } from "./test-mode";

describe("testModeFrom", () => {
  it('is on only for "1"', () => {
    expect(testModeFrom("1")).toBe(true);
    expect(testModeFrom(undefined)).toBe(false);
  });

  // A typo must fail the build, not quietly build without test mode.
  it.each(["true", "0", "", "yes"])("rejects %j", (value) => {
    expect(() => testModeFrom(value)).toThrow(
      /NEXT_PUBLIC_SONOPHILE_TEST_MODE must be "1" or unset/,
    );
  });
});

describe("sessionSeed", () => {
  it("is the fixed test seed in a test build", () => {
    expect(sessionSeed(true)).toBe(TEST_SESSION_SEED);
    expect(sessionSeed(true)).toBe(sessionSeed(true));
  });

  it("is random otherwise", () => {
    const seeds = new Set(Array.from({ length: 20 }, () => sessionSeed(false)));
    expect(seeds.size).toBeGreaterThan(1);
  });

  it("uses a valid seed for tests", () => {
    expect(Number.isInteger(TEST_SESSION_SEED)).toBe(true);
    expect(TEST_SESSION_SEED).toBeGreaterThanOrEqual(0);
    expect(TEST_SESSION_SEED).toBeLessThanOrEqual(MAX_SEED);
  });
});
