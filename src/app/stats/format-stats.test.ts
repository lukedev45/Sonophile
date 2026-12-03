import { describe, expect, it } from "vitest";
import { REVIEW_MIN_ITEMS } from "@/learning";
import {
  formatAccuracyPercent,
  formatMixUpLine,
  formatQuestionCount,
  formatReviewUnlockHint,
  formatShortLocalDate,
  formatWeekBarLabel,
  formatWeekRange,
} from "./format-stats";

describe("format-stats", () => {
  it("formats short local dates without using Date or local timezone offsets", () => {
    expect(formatShortLocalDate("2026-12-03")).toBe("3 Dec");
    expect(formatShortLocalDate("2027-01-15")).toBe("15 Jan");
  });

  it("formats same-month and cross-month rolling 7-day bucket ranges", () => {
    expect(
      formatWeekRange({
        startDate: "2026-12-01",
        endDate: "2026-12-07",
        itemsCorrect: 8,
        itemsTotal: 10,
        percent: 80,
      }),
    ).toBe("1–7 Dec");

    expect(
      formatWeekRange({
        startDate: "2026-11-27",
        endDate: "2026-12-03",
        itemsCorrect: 42,
        itemsTotal: 50,
        percent: 84,
      }),
    ).toBe("27 Nov – 3 Dec");
  });

  it("builds accessible labels for populated and empty weekly bars", () => {
    expect(
      formatWeekBarLabel({
        startDate: "2026-11-27",
        endDate: "2026-12-03",
        itemsCorrect: 42,
        itemsTotal: 50,
        percent: 84,
      }),
    ).toBe("27 Nov – 3 Dec: 84% (42 of 50 items right)");

    expect(
      formatWeekBarLabel({
        startDate: "2026-10-09",
        endDate: "2026-10-15",
        itemsCorrect: 0,
        itemsTotal: 0,
        percent: null,
      }),
    ).toBe("9–15 Oct: no items answered");
  });

  it("formats accuracy percentages and question counts", () => {
    expect(
      formatAccuracyPercent({ itemsCorrect: 0, itemsTotal: 0, percent: null }),
    ).toBe("—");
    expect(
      formatAccuracyPercent({ itemsCorrect: 17, itemsTotal: 20, percent: 85 }),
    ).toBe("85%");
    expect(formatQuestionCount(0)).toBe("0 questions");
    expect(formatQuestionCount(1)).toBe("1 question");
    expect(formatQuestionCount(12)).toBe("12 questions");
  });

  it("formats mix-up lines with Unicode flats and singular/plural counts", () => {
    expect(formatMixUpLine({ asked: "4", given: "5", count: 7 })).toBe(
      "Asked 4, answered 5: 7 times",
    );
    expect(formatMixUpLine({ asked: "b3", given: "b6", count: 1 })).toBe(
      "Asked ♭3, answered ♭6: 1 time",
    );
  });

  it("formats review unlock hints around the 50-item threshold", () => {
    expect(formatReviewUnlockHint(0)).toBe(
      `Answer ${REVIEW_MIN_ITEMS} more items in this skill to unlock review (0 of ${REVIEW_MIN_ITEMS}).`,
    );
    expect(formatReviewUnlockHint(REVIEW_MIN_ITEMS - 1)).toBe(
      `Answer 1 more item in this skill to unlock review (${REVIEW_MIN_ITEMS - 1} of ${REVIEW_MIN_ITEMS}).`,
    );
    expect(formatReviewUnlockHint(REVIEW_MIN_ITEMS)).toBe("Review unlocked");
    expect(formatReviewUnlockHint(REVIEW_MIN_ITEMS + 20)).toBe(
      "Review unlocked",
    );
  });
});
