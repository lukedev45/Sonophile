import { describe, expect, it } from "vitest";
import { answerButtonLabel, formatAnswer } from "./format-answer";

describe("formatAnswer", () => {
  it("formats leading flat signs as ♭ and preserves naturals, sharps and roman numerals", () => {
    expect(formatAnswer("1")).toBe("1");
    expect(formatAnswer("b3")).toBe("♭3");
    expect(formatAnswer("bb7")).toBe("♭♭7");
    expect(formatAnswer("#4")).toBe("#4");
    expect(formatAnswer("IV")).toBe("IV");
    expect(formatAnswer("bVII")).toBe("♭VII");
  });
});

describe("answerButtonLabel", () => {
  it("prefixes visible formatted labels with Answer so screen readers and WCAG 2.5.3 agree", () => {
    expect(answerButtonLabel("3")).toBe("Answer 3");
    expect(answerButtonLabel("b3")).toBe("Answer ♭3");
    expect(answerButtonLabel("#4")).toBe("Answer #4");
    expect(answerButtonLabel("IV")).toBe("Answer IV");
  });
});
