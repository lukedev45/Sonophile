import { describe, expect, it } from "vitest";
import {
  browserTimeZone,
  isValidTimeZone,
  localDateFor,
  MAX_TIME_ZONE_LENGTH,
} from "./local-date";

describe("isValidTimeZone", () => {
  it("accepts recognised IANA time zones including UTC, Europe/London and Pacific/Auckland", () => {
    for (const tz of [
      "UTC",
      "Europe/London",
      "Pacific/Auckland",
      "America/New_York",
      "Asia/Tokyo",
    ]) {
      expect(isValidTimeZone(tz)).toBe(true);
    }
  });

  it("rejects unknown, empty, padded and oversized time zone names", () => {
    for (const bad of [
      "",
      " ",
      " Europe/London",
      "Europe/London ",
      "Mars/Olympus",
      "Not/A_Zone",
      "a".repeat(MAX_TIME_ZONE_LENGTH + 1),
    ]) {
      expect(isValidTimeZone(bad)).toBe(false);
    }
  });
});

describe("localDateFor", () => {
  it("handles the UK spring clock change (28 March 2027) accurately", () => {
    // Day before BST begins (GMT = UTC): 23:30 UTC is still 27 March in London.
    expect(localDateFor("2027-03-27T23:30:00.000Z", "Europe/London")).toBe(
      "2027-03-27",
    );
    // Just before and after 01:00 UTC spring-forward (00:30 GMT -> 02:30 BST).
    expect(localDateFor("2027-03-28T00:30:00.000Z", "Europe/London")).toBe(
      "2027-03-28",
    );
    expect(localDateFor("2027-03-28T01:30:00.000Z", "Europe/London")).toBe(
      "2027-03-28",
    );
    // Evening of 28 March in BST (UTC+1): 23:30 UTC is 00:30 on 29 March in London!
    expect(localDateFor("2027-03-28T23:30:00.000Z", "Europe/London")).toBe(
      "2027-03-29",
    );
  });

  it("computes the local date ahead of UTC in Pacific/Auckland where local and UTC dates differ", () => {
    // In December, Pacific/Auckland is NZDT (UTC+13).
    // 2026-12-01T10:59:59Z is 23:59:59 on 1 Dec in Auckland.
    expect(localDateFor("2026-12-01T10:59:59.000Z", "Pacific/Auckland")).toBe(
      "2026-12-01",
    );
    // One second later: 2026-12-01T11:00:00Z is 00:00:00 on 2 Dec in Auckland.
    expect(localDateFor("2026-12-01T11:00:00.000Z", "Pacific/Auckland")).toBe(
      "2026-12-02",
    );
    expect(
      localDateFor(new Date("2026-12-01T12:00:00.000Z"), "Pacific/Auckland"),
    ).toBe("2026-12-02");
  });

  it("computes the local date behind UTC in America/Los_Angeles", () => {
    // December PST (UTC-8): 2026-12-02T07:30:00Z is 23:30 on 1 Dec in LA.
    expect(
      localDateFor("2026-12-02T07:30:00.000Z", "America/Los_Angeles"),
    ).toBe("2026-12-01");
  });

  it("throws RangeError for an invalid date or unknown time zone", () => {
    expect(() => localDateFor("not-a-date", "UTC")).toThrow(RangeError);
    expect(() =>
      localDateFor("2026-12-01T12:00:00.000Z", "Mars/Olympus"),
    ).toThrow(RangeError);
  });
});

describe("browserTimeZone", () => {
  it("returns the runtime IANA zone when valid and falls back to UTC otherwise", () => {
    expect(isValidTimeZone(browserTimeZone())).toBe(true);
    expect(browserTimeZone(() => "Pacific/Auckland")).toBe("Pacific/Auckland");
    expect(browserTimeZone(() => undefined)).toBe("UTC");
    expect(browserTimeZone(() => "Mars/Olympus")).toBe("UTC");
    expect(
      browserTimeZone(() => {
        throw new Error("Intl unavailable");
      }),
    ).toBe("UTC");
  });
});
