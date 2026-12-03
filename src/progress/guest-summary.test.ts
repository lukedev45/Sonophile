import { describe, expect, it } from "vitest";
import {
  ATTEMPT_IDS,
  exampleAttempt,
  exampleHarmonyAttempt,
  SESSION_IDS,
} from "./example-attempt.testutil";
import { createFakeStorage } from "./fake-storage.testutil";
import { openGuestStore } from "./guest-store";
import {
  attemptToLearningAttempt,
  meReviewResponseSchema,
  meSummaryResponseSchema,
  selectGuestReviewQuestions,
  summarizeGuestProgress,
  summarizeGuestSession,
} from "./guest-summary";

const [ID_A, ID_B] = ATTEMPT_IDS;

describe("attemptToLearningAttempt", () => {
  it("maps melody and harmony attempts and falls back to the current time zone when null", () => {
    const melody = exampleAttempt(ID_A, SESSION_IDS[0], {
      timeZone: null,
    });
    // 2026-11-25T09:30:00Z in Pacific/Auckland (UTC+13) is 22:30 on 2026-11-25.
    const convertedMelody = attemptToLearningAttempt(
      melody,
      "Pacific/Auckland",
    );
    expect(convertedMelody.localDate).toBe("2026-11-25");
    expect(convertedMelody.items).toEqual([
      { asked: "3", given: "3", correct: true },
      { asked: "2", given: "3", correct: false },
      { asked: "1", given: "1", correct: true },
    ]);

    const harmony = exampleHarmonyAttempt(ID_B, SESSION_IDS[1], {
      timeZone: "Pacific/Auckland",
    });
    // 2026-11-30T14:15:00Z in Pacific/Auckland (UTC+13) is 03:15 on 2026-12-01!
    const convertedHarmony = attemptToLearningAttempt(harmony, "Europe/London");
    expect(convertedHarmony.localDate).toBe("2026-12-01");
    expect(convertedHarmony.items).toEqual([
      { asked: "I", given: "I", correct: true },
      { asked: "IV", given: "V", correct: false },
      { asked: "V", given: "V", correct: true },
    ]);
  });
});

describe("summarizeGuestProgress and summarizeGuestSession", () => {
  it("computes the guest summary from local attempts and dailyGoal while ignoring pendingUploads", () => {
    const storage = createFakeStorage();
    const store = openGuestStore(() => storage);
    store.setDailyGoal(2);

    // 10-question passing session in guest attempts.
    const sessionId = SESSION_IDS[0];
    for (let i = 0; i < 10; i += 1) {
      store.save({
        ...exampleAttempt(
          `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
          sessionId,
          { timeZone: "Europe/London" },
        ),
        levelId: "melody-major-1",
        fullyCorrect: true,
        answeredAt: new Date(Date.UTC(2026, 11, 3, 10, i, 0)).toISOString(),
        items: [
          {
            position: 0,
            asked: { degree: "1", scalePosition: 0 },
            given: "1",
            correct: true,
          },
        ],
      });
    }

    // Pending signed-in upload must NOT be counted as guest XP.
    store.enqueuePending(exampleHarmonyAttempt(ID_B));

    const now = new Date("2026-12-03T12:00:00.000Z");
    const summary = summarizeGuestProgress(store, {
      now,
      timeZone: "Europe/London",
    });
    const outcome = summarizeGuestSession(store, sessionId, {
      now,
      timeZone: "Europe/London",
    });

    expect(summary.totalAttempts).toBe(10);
    expect(summary.totalXp).toBe(10 + 5 + 10);
    expect(summary.currentStreak).toBe(1);
    expect(summary.dailyGoal).toEqual({
      target: 2,
      sessionsToday: 1,
      met: false,
    });
    expect(summary.levels["melody-major-1"]?.passed).toBe(true);
    expect(summary.levels["melody-major-2"]?.open).toBe(true);
    expect(summary.continueLevelId).toBe("melody-major-2");

    expect(outcome).toEqual({
      sessionId,
      sessionKind: "level",
      finished: true,
      itemXp: 10,
      sessionXp: 5,
      firstPassXp: 10,
      totalXp: 25,
      newlyPassed: true,
      countedStreakDay: true,
      currentStreak: 1,
      dailyGoal: { target: 2, sessionsToday: 1, met: false },
    });

    // Validates cleanly through the shared API response schema.
    expect(
      meSummaryResponseSchema.parse({ summary, sessionOutcome: outcome }),
    ).toEqual({ summary, sessionOutcome: outcome });

    // Default options (using runtime Date and browserTimeZone) also work cleanly.
    const withDefaults = summarizeGuestProgress(store);
    expect(withDefaults.totalXp).toBe(25);
    const sessionWithDefaults = summarizeGuestSession(store, sessionId);
    expect(sessionWithDefaults.totalXp).toBe(25);

    // Weighted review selection works from guest storage with explicit or default options.
    const specs = selectGuestReviewQuestions(store, "melody-major", 2026, {
      now,
      timeZone: "Europe/London",
    });
    expect(specs).toHaveLength(10);
    expect(selectGuestReviewQuestions(store, "melody-major", 2026)).toEqual(
      specs,
    );
    expect(
      meReviewResponseSchema.parse({
        skillId: "melody-major",
        reviewAvailable: false,
        itemsAnswered: 10,
        itemsRequired: 50,
        seed: 2026,
        questions: specs,
      }).questions,
    ).toEqual(specs);
  });
});
