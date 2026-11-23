import { describe, expect, it } from "vitest";
import { MAX_SEED, MELODY_PRESETS } from "@/theory";
import {
  formFromRecipe,
  nextSeed,
  parseSeed,
  randomSeed,
  recipeFromForm,
  toggleDegree,
} from "./melody-form";

describe("formFromRecipe and recipeFromForm", () => {
  it("round-trip every preset", () => {
    for (const recipe of Object.values(MELODY_PRESETS)) {
      const back = recipeFromForm(formFromRecipe(recipe));
      expect(back.length).toBe(recipe.length);
      expect(back.degrees).toEqual(recipe.degrees);
      expect(back.range).toEqual(recipe.range);
      expect(back.maxMove).toBe(recipe.maxMove);
      expect(back.endDegrees).toEqual(recipe.endDegrees);
    }
  });

  it("treats no start or end degrees ticked as any degree", () => {
    const form = formFromRecipe(MELODY_PRESETS.A);
    expect(form.startDegrees).toEqual([]);
    expect(recipeFromForm(form).startDegrees).toBeUndefined();
    expect(
      recipeFromForm({ ...form, endDegrees: [] }).endDegrees,
    ).toBeUndefined();
  });
});

describe("toggleDegree", () => {
  it("adds in order and removes", () => {
    expect(toggleDegree([1, 5], 3)).toEqual([1, 3, 5]);
    expect(toggleDegree([1, 3, 5], 3)).toEqual([1, 5]);
  });
});

describe("seeds", () => {
  it("picks a random seed from 31 random bits", () => {
    expect(randomSeed((array) => array.fill(0xffffffff))).toBe(MAX_SEED);
    expect(randomSeed((array) => array.fill(0))).toBe(0);
    expect(randomSeed((array) => array.fill(7))).toBe(3);
  });

  it("uses the browser's generator by default", () => {
    const seed = randomSeed();
    expect(Number.isInteger(seed)).toBe(true);
    expect(seed).toBeGreaterThanOrEqual(0);
    expect(seed).toBeLessThanOrEqual(MAX_SEED);
  });

  it("steps to the next seed, wrapping at the largest", () => {
    expect(nextSeed(1)).toBe(2);
    expect(nextSeed(MAX_SEED)).toBe(0);
  });

  it.each([
    ["42", 42],
    [" 7 ", 7],
    ["0", 0],
    [String(MAX_SEED), MAX_SEED],
    [String(MAX_SEED + 1), undefined],
    ["-1", undefined],
    ["1.5", undefined],
    ["", undefined],
    ["abc", undefined],
  ])("reads %j as %s", (text, expected) => {
    expect(parseSeed(text)).toBe(expected);
  });
});
