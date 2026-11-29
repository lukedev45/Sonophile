import { describe, expect, it } from "vitest";
import { MAX_SEED, MELODY_PRESETS } from "@/theory";
import {
  formFromRecipe,
  nextSeed,
  parsePosition,
  parseSeed,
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

describe("parsePosition", () => {
  it.each([
    ["0", 0],
    ["-0", 0],
    ["7", 7],
    ["-3", -3],
    [" -7 ", -7],
    ["", undefined],
    ["-", undefined],
    ["1.5", undefined],
    ["abc", undefined],
  ])("reads %j as %s", (text, expected) => {
    const parsed = parsePosition(text);
    expect(parsed).toBe(expected);
    if (expected === 0) expect(Object.is(parsed, 0)).toBe(true);
  });
});
