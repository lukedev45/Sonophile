import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  addDays,
  civilFromDays,
  daysFromCivil,
  diffDays,
  isValidLocalDate,
  parseLocalDate,
} from "./local-date";

describe("local-date (pure civil calendar math)", () => {
  it("maps 1970-01-01 to day 0 and round-trips", () => {
    expect(daysFromCivil(1970, 1, 1)).toBe(0);
    expect(civilFromDays(0)).toBe("1970-01-01");
    expect(parseLocalDate("1970-01-01")).toEqual({
      year: 1970,
      month: 1,
      day: 1,
      dayNumber: 0,
    });
  });

  it("handles month, year and leap-year boundaries without Date", () => {
    // Non-leap year (2026)
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(isValidLocalDate("2026-02-29")).toBe(false);

    // Leap year divisible by 4 (2028)
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2028-02-29", 1)).toBe("2028-03-01");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
    expect(isValidLocalDate("2028-02-29")).toBe(true);

    // Century rules: 2000 is leap, 1900 and 2100 are not
    expect(isValidLocalDate("2000-02-29")).toBe(true);
    expect(isValidLocalDate("1900-02-29")).toBe(false);
    expect(isValidLocalDate("2100-02-29")).toBe(false);

    // Year rollover
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
    expect(diffDays("2027-01-01", "2026-12-31")).toBe(1);
    expect(diffDays("2026-12-31", "2027-01-01")).toBe(-1);
  });

  it("rejects malformed or out-of-range dates and non-integer day offsets", () => {
    for (const invalid of [
      "",
      "2026-1-01",
      "2026-01-1",
      "2026/01/01",
      "2026-00-10",
      "2026-13-01",
      "2026-04-31",
      "2026-02-29",
      "not-a-date",
    ]) {
      expect(isValidLocalDate(invalid)).toBe(false);
      expect(() => parseLocalDate(invalid)).toThrow(RangeError);
    }

    expect(() => addDays("2026-12-01", 1.5)).toThrow(RangeError);
    expect(() => civilFromDays(Number.NaN)).toThrow(RangeError);
  });

  it("satisfies round-trip and addition identities across arbitrary dates", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -50_000, max: 50_000 }),
        fc.integer({ min: -5_000, max: 5_000 }),
        (dayNumber, delta) => {
          const text = civilFromDays(dayNumber);
          const parsed = parseLocalDate(text);
          expect(parsed.dayNumber).toBe(dayNumber);
          expect(isValidLocalDate(text)).toBe(true);

          const shifted = addDays(text, delta);
          expect(diffDays(shifted, text)).toBe(delta);
          expect(addDays(shifted, -delta)).toBe(text);
        },
      ),
    );
  });
});
