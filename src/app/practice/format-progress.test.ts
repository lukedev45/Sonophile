import { describe, expect, it } from "vitest";
import { formatLevelProgress } from "./format-progress";

describe("formatLevelProgress", () => {
  it("returns null when a level has no progress", () => {
    expect(formatLevelProgress(undefined)).toBeNull();
    expect(
      formatLevelProgress({
        questionsAnswered: 0,
        sessionsFinished: 0,
        bestSessionScore: null,
        lastPractisedAt: null,
      }),
    ).toBeNull();
  });

  it("formats partial progress without finished sessions", () => {
    expect(
      formatLevelProgress({
        questionsAnswered: 1,
        sessionsFinished: 0,
        bestSessionScore: null,
        lastPractisedAt: "2026-12-01T10:00:00.000Z",
      }),
    ).toBe("1 question");

    expect(
      formatLevelProgress({
        questionsAnswered: 4,
        sessionsFinished: 0,
        bestSessionScore: null,
        lastPractisedAt: "2026-12-01T10:00:00.000Z",
      }),
    ).toBe("4 questions");
  });

  it("formats finished sessions and best session score identically for guests and accounts", () => {
    expect(
      formatLevelProgress({
        questionsAnswered: 10,
        sessionsFinished: 1,
        bestSessionScore: 80,
        lastPractisedAt: "2026-12-01T10:00:00.000Z",
      }),
    ).toBe("10 questions · 1 session · Best 80%");

    expect(
      formatLevelProgress({
        questionsAnswered: 25,
        sessionsFinished: 2,
        bestSessionScore: 95,
        lastPractisedAt: "2026-12-02T10:00:00.000Z",
      }),
    ).toBe("25 questions · 2 sessions · Best 95%");
  });
});
