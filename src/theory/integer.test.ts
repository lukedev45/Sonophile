import { describe, expect, it } from "vitest";
import { mod } from "./integer";

describe("mod", () => {
  it("wraps negative numbers to a non-negative remainder", () => {
    expect(mod(-1, 7)).toBe(6);
    expect(mod(-8, 7)).toBe(6);
    expect(mod(-13, 12)).toBe(11);
  });

  it("leaves numbers already in range alone and wraps those above", () => {
    expect(mod(3, 7)).toBe(3);
    expect(mod(13, 12)).toBe(1);
  });

  it("gives 0, never -0, for multiples of the divisor", () => {
    expect(Object.is(mod(-7, 7), 0)).toBe(true);
    expect(Object.is(mod(14, 7), 0)).toBe(true);
  });
});
