import { describe, expect, it } from "vitest";
import { PROGRESSION_PRESETS } from "@/theory";
import {
  defaultProgressionForm,
  formFromProgressionRecipe,
  recipeFromProgressionForm,
  toggleNumeral,
} from "./progression-form";

describe("formFromProgressionRecipe and recipeFromProgressionForm", () => {
  it("round-trips a recipe with optional start/end filters", () => {
    const form = formFromProgressionRecipe(PROGRESSION_PRESETS.B);
    expect(form).toEqual({
      length: 4,
      chords: ["I", "IV", "V", "vi"],
      startChords: ["I"],
      endChords: [],
      allowRepeats: false,
    });
    expect(recipeFromProgressionForm(form)).toEqual({
      length: 4,
      chords: ["I", "IV", "V", "vi"],
      startChords: ["I"],
      endChords: undefined,
      allowRepeats: false,
    });
  });

  it("preserves explicit end chords and allowRepeats", () => {
    const recipe = recipeFromProgressionForm({
      length: 3,
      chords: ["I", "IV", "V"],
      startChords: [],
      endChords: ["I"],
      allowRepeats: true,
    });
    expect(recipe).toEqual({
      length: 3,
      chords: ["I", "IV", "V"],
      startChords: undefined,
      endChords: ["I"],
      allowRepeats: true,
    });
  });
});

describe("toggleNumeral", () => {
  const ORDER = ["I", "ii", "iii", "IV", "V", "vi", "vii°"];

  it("adds a numeral in the given scale order", () => {
    expect(toggleNumeral(["I", "V"], "IV", ORDER)).toEqual(["I", "IV", "V"]);
    expect(toggleNumeral(["I", "IV", "V"], "ii", ORDER)).toEqual([
      "I",
      "ii",
      "IV",
      "V",
    ]);
  });

  it("removes a numeral that is already selected", () => {
    expect(toggleNumeral(["I", "IV", "V"], "IV", ORDER)).toEqual(["I", "V"]);
  });
});

describe("defaultProgressionForm", () => {
  it("builds a sensible 4-chord starting form for major and minor modes", () => {
    expect(defaultProgressionForm("major")).toEqual({
      length: 4,
      chords: ["I", "IV", "V", "vi"],
      startChords: ["I"],
      endChords: [],
      allowRepeats: false,
    });
    expect(defaultProgressionForm("minor")).toEqual({
      length: 4,
      chords: ["i", "iv", "v", "bVI"],
      startChords: ["i"],
      endChords: [],
      allowRepeats: false,
    });
  });
});
