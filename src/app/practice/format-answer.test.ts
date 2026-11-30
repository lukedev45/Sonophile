import { describe, expect, it } from "vitest";
import { formatAnswer } from "./format-answer";

describe("formatAnswer", () => {
  it("turns leading flat signs into ♭ for display", () => {
    expect(formatAnswer("b3")).toBe("♭3");
    expect(formatAnswer("b6")).toBe("♭6");
    expect(formatAnswer("b7")).toBe("♭7");
    expect(formatAnswer("bb7")).toBe("♭♭7");
    expect(formatAnswer("bII")).toBe("♭II");
    expect(formatAnswer("bVII")).toBe("♭VII");
  });

  it("leaves natural and sharp answers unchanged", () => {
    expect(formatAnswer("1")).toBe("1");
    expect(formatAnswer("5")).toBe("5");
    expect(formatAnswer("#4")).toBe("#4");
    expect(formatAnswer("IV")).toBe("IV");
    expect(formatAnswer("vi")).toBe("vi");
  });
});
