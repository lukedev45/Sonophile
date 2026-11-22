import { describe, expect, it } from "vitest";
import { parseError } from "./parse-error";

describe("parseError", () => {
  it("is a SyntaxError naming the kind, the quoted input and the reason", () => {
    const error = parseError("pitch", " C4", "it starts with a space");
    expect(error).toBeInstanceOf(SyntaxError);
    expect(error.message).toBe('Invalid pitch " C4": it starts with a space');
  });
});
