import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { MAX_SEED } from "@/theory";
import { questionSeeds } from "./session-seeds";

const sessionSeed = fc.integer({ min: 0, max: MAX_SEED });

describe("questionSeeds", () => {
  it("gives the same seeds for the same session seed", () => {
    fc.assert(
      fc.property(sessionSeed, (seed) => {
        expect(questionSeeds(seed, 10)).toEqual(questionSeeds(seed, 10));
      }),
      { numRuns: 500 },
    );
  });

  it("gives `count` valid question seeds", () => {
    fc.assert(
      fc.property(sessionSeed, fc.integer({ min: 0, max: 50 }), (seed, n) => {
        const seeds = questionSeeds(seed, n);
        expect(seeds).toHaveLength(n);
        for (const value of seeds) {
          expect(Number.isInteger(value)).toBe(true);
          expect(value).toBeGreaterThanOrEqual(0);
          expect(value).toBeLessThanOrEqual(MAX_SEED);
        }
      }),
      { numRuns: 500 },
    );
  });

  it("starts the same way however many seeds are asked for", () => {
    expect(questionSeeds(5, 3)).toEqual(questionSeeds(5, 10).slice(0, 3));
  });

  it("gives different questions within a session, and in different sessions", () => {
    const first = questionSeeds(1, 10);
    expect(new Set(first).size).toBe(10);
    expect(questionSeeds(2, 10)).not.toEqual(first);
  });

  it("gives no seeds for a count of 0", () => {
    expect(questionSeeds(1, 0)).toEqual([]);
  });

  it.each([-1, 1.5, Number.NaN])("rejects a count of %s", (count) => {
    expect(() => questionSeeds(1, count)).toThrow(RangeError);
  });

  it("rejects an invalid session seed", () => {
    expect(() => questionSeeds(-1, 10)).toThrow(RangeError);
  });
});
