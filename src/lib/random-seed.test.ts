import { describe, expect, it } from "vitest";
import { MAX_SEED } from "@/theory";
import { randomSeed } from "./random-seed";

describe("randomSeed", () => {
  it("picks a random seed from 31 random bits", () => {
    expect(randomSeed((array) => array.fill(0xffffffff))).toBe(MAX_SEED);
    expect(randomSeed((array) => array.fill(0))).toBe(0);
    expect(randomSeed((array) => array.fill(7))).toBe(3);
  });

  it("uses the platform's generator by default", () => {
    const seed = randomSeed();
    expect(Number.isInteger(seed)).toBe(true);
    expect(seed).toBeGreaterThanOrEqual(0);
    expect(seed).toBeLessThanOrEqual(MAX_SEED);
  });
});
