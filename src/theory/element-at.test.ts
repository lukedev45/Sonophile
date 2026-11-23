import { describe, expect, it } from "vitest";
import { elementAt } from "./element-at";

describe("elementAt", () => {
  it("returns the item at the index", () => {
    expect(elementAt(["a", "b", "c"], 0)).toBe("a");
    expect(elementAt(["a", "b", "c"], 2)).toBe("c");
  });

  it.each([-1, 3, 1.5])("throws for index %d of a list of 3", (index) => {
    expect(() => elementAt(["a", "b", "c"], index)).toThrow(RangeError);
    expect(() => elementAt(["a", "b", "c"], index)).toThrow(
      `No item at index ${index} of a list of 3`,
    );
  });
});
