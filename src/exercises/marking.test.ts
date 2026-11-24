import { describe, expect, it } from "vitest";
import { markAnswers } from "./marking";

describe("markAnswers", () => {
  it("marks each answer right or wrong against the one asked, in order", () => {
    expect(markAnswers(["1", "3", "5"], ["1", "4", "5"])).toEqual([
      { asked: "1", given: "1", correct: true },
      { asked: "3", given: "4", correct: false },
      { asked: "5", given: "5", correct: true },
    ]);
  });

  it("knows nothing about scale degrees: any answer vocabulary works", () => {
    // Roman numerals, as Phase 3's chord exercises will use.
    expect(markAnswers(["I", "IV", "V"], ["I", "ii", "V"])).toEqual([
      { asked: "I", given: "I", correct: true },
      { asked: "IV", given: "ii", correct: false },
      { asked: "V", given: "V", correct: true },
    ]);
  });

  it("needs one answer for each item asked", () => {
    expect(() => markAnswers(["1", "2"], ["1"])).toThrow(
      new RangeError("2 items need 2 answers, not 1"),
    );
  });
});
