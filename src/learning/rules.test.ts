import { describe, expect, it } from "vitest";
import { type Skill, SKILLS } from "@/exercises";
import { elementAt } from "@/theory";
import {
  ACCURACY_WINDOW_DAYS,
  DAILY_GOAL_OPTIONS,
  DEFAULT_DAILY_GOAL,
  type LearningAttempt,
  type LearningAttemptItem,
  MIXUP_WINDOW_ITEMS,
  PASS_SCORE_PERCENT,
  REVIEW_MIN_ITEMS,
  REVIEW_SESSION_LENGTH,
  summarizeLearning,
  summarizeSessionOutcome,
  TOP_MIXUPS_LIMIT,
  WEEKLY_STRIP_WEEKS,
  XP_FIRST_LEVEL_PASS,
  XP_PER_CORRECT_ITEM,
  XP_PER_FINISHED_SESSION,
} from "./index";

// Helpers for readable, hand-verifiable rule tests. Each attempt defaults to
// one-item melody-major-1 on 2026-12-01 unless overridden.

let nextMs = 1_796_112_000_000; // 2026-12-01T08:00:00Z

function item(
  asked: string,
  given: string = asked,
  correct: boolean = asked === given,
): LearningAttemptItem {
  return { asked, given, correct };
}

function attempt(
  overrides: Partial<LearningAttempt> & {
    items?: readonly LearningAttemptItem[];
  } = {},
): LearningAttempt {
  nextMs += 1_000;
  return {
    exercise: "melody",
    levelId: "melody-major-1",
    sessionId: "session-1",
    sessionKind: "level",
    localDate: "2026-12-01",
    answeredAtMs: nextMs,
    items: [item("1")],
    ...overrides,
  };
}

function sessionAttempts(options: {
  levelId?: string;
  exercise?: "melody" | "harmony";
  sessionId: string;
  sessionKind?: "level" | "review";
  localDate?: string;
  count?: number;
  startMs?: number;
  itemsFor?: (index: number) => readonly LearningAttemptItem[];
}): LearningAttempt[] {
  const {
    levelId = "melody-major-1",
    exercise = levelId.startsWith("harmony") ? "harmony" : "melody",
    sessionId,
    sessionKind = "level",
    localDate = "2026-12-01",
    count = 10,
    startMs,
    itemsFor = () => [item("1")],
  } = options;

  return Array.from({ length: count }, (_, index) =>
    attempt({
      exercise,
      levelId,
      sessionId,
      sessionKind,
      localDate,
      answeredAtMs:
        startMs !== undefined ? startMs + index * 1_000 : (nextMs += 1_000),
      items: itemsFor(index),
    }),
  );
}

describe("learning rule defaults", () => {
  it("exposes every Phase 5 default as a named constant", () => {
    expect(PASS_SCORE_PERCENT).toBe(80);
    expect(XP_PER_CORRECT_ITEM).toBe(1);
    expect(XP_PER_FINISHED_SESSION).toBe(5);
    expect(XP_FIRST_LEVEL_PASS).toBe(10);
    expect(DAILY_GOAL_OPTIONS).toEqual([1, 2, 3]);
    expect(DEFAULT_DAILY_GOAL).toBe(1);
    expect(ACCURACY_WINDOW_DAYS).toBe(30);
    expect(MIXUP_WINDOW_ITEMS).toBe(300);
    expect(TOP_MIXUPS_LIMIT).toBe(5);
    expect(WEEKLY_STRIP_WEEKS).toBe(8);
    expect(REVIEW_MIN_ITEMS).toBe(50);
    expect(REVIEW_SESSION_LENGTH).toBe(10);
  });
});

describe("empty history", () => {
  it("opens level 1 of every skill, locks all later levels, and reports zero XP and streak", () => {
    const summary = summarizeLearning({
      attempts: [],
      today: "2026-12-03",
    });

    expect(summary.totalAttempts).toBe(0);
    expect(summary.totalXp).toBe(0);
    expect(summary.xpToday).toBe(0);
    expect(summary.currentStreak).toBe(0);
    expect(summary.longestStreak).toBe(0);
    expect(summary.dailyGoal).toEqual({
      target: 1,
      sessionsToday: 0,
      met: false,
    });
    expect(summary.continueLevelId).toBe("melody-major-1");

    for (const skill of SKILLS) {
      const skillSummary = summary.skills[skill.id];
      expect(skillSummary).toBeDefined();
      expect(skillSummary?.openLevelIds).toEqual([skill.levels[0]?.id]);
      expect(skillSummary?.passedCount).toBe(0);
      expect(skillSummary?.totalLevels).toBe(skill.levels.length);
      expect(skillSummary?.itemsAnsweredAllTime).toBe(0);
      expect(skillSummary?.questionsAnswered30d).toBe(0);
      expect(skillSummary?.questionsAnsweredAllTime).toBe(0);
      expect(skillSummary?.accuracy30d).toEqual({
        itemsCorrect: 0,
        itemsTotal: 0,
        percent: null,
      });
      expect(skillSummary?.accuracyAllTime).toEqual({
        itemsCorrect: 0,
        itemsTotal: 0,
        percent: null,
      });
      expect(skillSummary?.topMixUps).toEqual([]);
      expect(skillSummary?.reviewAvailable).toBe(false);

      skill.levels.forEach((level, index) => {
        const levelSummary = summary.levels[level.id];
        expect(levelSummary?.open).toBe(index === 0);
        expect(levelSummary?.passed).toBe(false);
        expect(levelSummary?.status).toBe(index === 0 ? "open" : "locked");
        expect(levelSummary?.sessionsFinished).toBe(0);
        expect(levelSummary?.bestSessionScore).toBeNull();
      });
    }

    expect(summary.weeklyAccuracy).toHaveLength(8);
    expect(summary.weeklyAccuracy[0]).toEqual({
      startDate: "2026-10-09",
      endDate: "2026-10-15",
      itemsCorrect: 0,
      itemsTotal: 0,
      percent: null,
    });
    expect(summary.weeklyAccuracy[7]).toEqual({
      startDate: "2026-11-27",
      endDate: "2026-12-03",
      itemsCorrect: 0,
      itemsTotal: 0,
      percent: null,
    });
  });

  it("handles an empty skills list without crashing", () => {
    const summary = summarizeLearning({
      attempts: [],
      skills: [],
      today: "2026-12-03",
    });
    expect(summary.continueLevelId).toBe("");
    expect(summary.levels).toEqual({});
    expect(summary.skills).toEqual({});
  });
});

describe("Rule 1: Session", () => {
  it("does not count a session of 9 questions as finished", () => {
    const attempts = sessionAttempts({
      sessionId: "nine-questions",
      count: 9,
      localDate: "2026-12-03",
    });

    const summary = summarizeLearning({ attempts, today: "2026-12-03" });
    const level = summary.levels["melody-major-1"];
    expect(level?.questionsAnswered).toBe(9);
    expect(level?.sessionsFinished).toBe(0);
    expect(level?.bestSessionScore).toBeNull();
    expect(level?.passed).toBe(false);
    // Only item XP (9 * 1), no +5 session XP, no +10 first-pass XP.
    expect(summary.totalXp).toBe(9);
    expect(summary.currentStreak).toBe(0);
    expect(summary.dailyGoal.sessionsToday).toBe(0);
  });

  it("counts attempts with no sessionId for XP and accuracy, never as a finished session", () => {
    const attempts = Array.from({ length: 12 }, (_, index) =>
      attempt({
        sessionId: null,
        localDate: "2026-12-03",
        answeredAtMs: 1_000 + index * 1_000,
        items: [item("1", index < 9 ? "1" : "2")],
      }),
    );

    const summary = summarizeLearning({ attempts, today: "2026-12-03" });
    expect(summary.levels["melody-major-1"]?.sessionsFinished).toBe(0);
    expect(summary.levels["melody-major-1"]?.bestSessionScore).toBeNull();
    expect(summary.levels["melody-major-1"]?.passed).toBe(false);
    expect(summary.levels["melody-major-1"]?.accuracy30d).toEqual({
      itemsCorrect: 9,
      itemsTotal: 12,
      percent: 75,
    });
    expect(summary.totalXp).toBe(9);
    expect(summary.currentStreak).toBe(0);
    expect(summary.dailyGoal.sessionsToday).toBe(0);
  });

  it("counts a finished multi-level review session for XP, streak and daily goal, never as a level session or pass", () => {
    // 10 review questions across melody-major-1 and melody-major-2 under one sessionId.
    const review = Array.from({ length: 10 }, (_, index) =>
      attempt({
        levelId: index < 5 ? "melody-major-1" : "melody-major-2",
        sessionId: "review-1",
        sessionKind: "review",
        localDate: "2026-12-03",
        answeredAtMs: 10_000 + index * 1_000,
        items: [item("1")],
      }),
    );

    const summary = summarizeLearning({
      attempts: review,
      today: "2026-12-03",
    });

    expect(summary.levels["melody-major-1"]?.sessionsFinished).toBe(0);
    expect(summary.levels["melody-major-1"]?.bestSessionScore).toBeNull();
    expect(summary.levels["melody-major-1"]?.passed).toBe(false);
    expect(summary.levels["melody-major-2"]?.open).toBe(false);
    // 10 item XP + 5 finished review session XP = 15 (no +10 first-pass XP).
    expect(summary.totalXp).toBe(15);
    expect(summary.xpToday).toBe(15);
    expect(summary.currentStreak).toBe(1);
    expect(summary.dailyGoal).toEqual({
      target: 1,
      sessionsToday: 1,
      met: true,
    });
  });

  it("locks a finished session's score and completion day at its first sessionLength attempts", () => {
    // First 10 attempts score 8/10 = 80% on Dec 1 (passes).
    const firstTen = sessionAttempts({
      sessionId: "oversized",
      localDate: "2026-12-01",
      startMs: 1_000,
      itemsFor: (index) => [item("1", index < 8 ? "1" : "2")],
    });
    // An extra wrong attempt sharing the same sessionId on Dec 2 must not
    // drop the score to 73%, un-pass the level, or move the streak day to Dec 2.
    const eleventh = attempt({
      sessionId: "oversized",
      localDate: "2026-12-02",
      answeredAtMs: 500_000,
      items: [item("1", "2")],
    });

    const summary = summarizeLearning({
      attempts: [...firstTen, eleventh],
      today: "2026-12-02",
    });

    expect(summary.levels["melody-major-1"]?.passed).toBe(true);
    expect(summary.levels["melody-major-1"]?.bestSessionScore).toBe(80);
    // Completion day stayed Dec 1 (yesterday), so streak is 1 and sessionsToday is 0.
    expect(summary.currentStreak).toBe(1);
    expect(summary.dailyGoal.sessionsToday).toBe(0);
    expect(summary.totalXp).toBe(8 + 5 + 10);
  });

  it("uses each level's own sessionLength and still handles retired unknown levels safely", () => {
    const firstLevel = elementAt(elementAt(SKILLS, 0).levels, 0);
    const customSkill: Skill = {
      id: "melody-major",
      name: "Custom",
      shortName: "Custom",
      levels: [
        {
          ...firstLevel,
          id: "short-level",
          sessionLength: 3,
        },
      ],
    };

    const shortSession = sessionAttempts({
      levelId: "short-level",
      sessionId: "short-1",
      count: 3,
      localDate: "2026-12-03",
      itemsFor: () => [item("1")],
    });
    const retiredSession = sessionAttempts({
      levelId: "retired-level-99",
      sessionId: "retired-1",
      count: 10,
      localDate: "2026-12-02",
      itemsFor: () => [item("1")],
    });

    const summary = summarizeLearning({
      attempts: [...retiredSession, ...shortSession],
      skills: [customSkill],
      today: "2026-12-03",
    });

    expect(summary.levels["short-level"]?.sessionsFinished).toBe(1);
    expect(summary.levels["short-level"]?.passed).toBe(true);
    expect(summary.levels["retired-level-99"]).toBeUndefined();
    // Both days count towards streak and XP (10+5+10 for retired + 3+5+10 for short).
    expect(summary.currentStreak).toBe(2);
    expect(summary.totalXp).toBe(25 + 18);
    expect(summary.xpToday).toBe(18);
  });
});

describe("Rule 2 & 3: Session score and passing a level", () => {
  it("rounds halves up for session score and fails at 79% while passing at 80%", () => {
    // 10 questions of 10 items = 100 items, 79 right -> 79% (does not pass)
    const seventyNine = sessionAttempts({
      sessionId: "score-79",
      localDate: "2026-12-01",
      itemsFor: (index) =>
        Array.from({ length: 10 }, (_, itemIndex) => {
          const globalIndex = index * 10 + itemIndex;
          return item("1", globalIndex < 79 ? "1" : "2");
        }),
    });

    const failed = summarizeLearning({
      attempts: seventyNine,
      today: "2026-12-01",
    });
    expect(failed.levels["melody-major-1"]?.bestSessionScore).toBe(79);
    expect(failed.levels["melody-major-1"]?.passed).toBe(false);
    expect(failed.levels["melody-major-2"]?.open).toBe(false);
    expect(failed.totalXp).toBe(79 + 5);

    // 10 questions of 20 items = 200 items, 159 right -> 79.5% rounds up to 80% (passes)
    const halfUp = sessionAttempts({
      sessionId: "score-79-5",
      localDate: "2026-12-02",
      itemsFor: (index) =>
        Array.from({ length: 20 }, (_, itemIndex) => {
          const globalIndex = index * 20 + itemIndex;
          return item("1", globalIndex < 159 ? "1" : "2");
        }),
    });

    const passed = summarizeLearning({
      attempts: [...seventyNine, ...halfUp],
      today: "2026-12-02",
    });
    expect(passed.levels["melody-major-1"]?.bestSessionScore).toBe(80);
    expect(passed.levels["melody-major-1"]?.passed).toBe(true);
    expect(passed.levels["melody-major-2"]?.open).toBe(true);
    expect(passed.totalXp).toBe(79 + 5 + 159 + 5 + 10);
  });

  it("scores a degenerate zero-item finished session as 0%", () => {
    const emptyItems = sessionAttempts({
      sessionId: "zero-items",
      localDate: "2026-12-03",
      itemsFor: () => [],
    });
    const summary = summarizeLearning({
      attempts: emptyItems,
      today: "2026-12-03",
    });
    expect(summary.levels["melody-major-1"]?.bestSessionScore).toBe(0);
    expect(summary.levels["melody-major-1"]?.passed).toBe(false);
  });

  it("never passes a level via a review session even with 100% at one level", () => {
    const perfectReview = sessionAttempts({
      levelId: "melody-major-1",
      sessionId: "review-100",
      sessionKind: "review",
      localDate: "2026-12-03",
      itemsFor: () => [item("1")],
    });
    const summary = summarizeLearning({
      attempts: perfectReview,
      today: "2026-12-03",
    });
    expect(summary.levels["melody-major-1"]?.passed).toBe(false);
    expect(summary.levels["melody-major-2"]?.open).toBe(false);
    expect(summary.totalXp).toBe(10 + 5);
  });

  it("keeps a passed level passed even after a later lower-scoring session", () => {
    const passSession = sessionAttempts({
      sessionId: "pass-1",
      localDate: "2026-12-01",
      itemsFor: (index) => [item("1", index < 9 ? "1" : "2")], // 90%
    });
    const failLater = sessionAttempts({
      sessionId: "fail-2",
      localDate: "2026-12-02",
      itemsFor: () => [item("1", "2")], // 0%
    });

    const summary = summarizeLearning({
      attempts: [...passSession, ...failLater],
      today: "2026-12-02",
    });
    expect(summary.levels["melody-major-1"]?.passed).toBe(true);
    expect(summary.levels["melody-major-1"]?.bestSessionScore).toBe(90);
    expect(summary.levels["melody-major-1"]?.sessionsFinished).toBe(2);
    expect(summary.levels["melody-major-2"]?.open).toBe(true);
  });
});

describe("Rule 4 & 5: Open levels and Continue", () => {
  it("opens level N+1 in the same skill only, and preserves skipped Phase 4 passes as playable", () => {
    const passLevel1 = sessionAttempts({
      levelId: "melody-major-1",
      sessionId: "m1",
      localDate: "2026-12-01",
    });
    // Simulates a pre-Phase-5 user who passed level 5 before locks existed.
    const passLevel5 = sessionAttempts({
      levelId: "melody-major-5",
      sessionId: "m5",
      localDate: "2026-12-01",
    });

    const summary = summarizeLearning({
      attempts: [...passLevel1, ...passLevel5],
      today: "2026-12-01",
    });

    expect(summary.levels["melody-major-1"]?.status).toBe("passed");
    expect(summary.levels["melody-major-2"]?.status).toBe("open");
    expect(summary.levels["melody-major-3"]?.status).toBe("locked");
    expect(summary.levels["melody-major-4"]?.status).toBe("locked");
    expect(summary.levels["melody-major-5"]?.status).toBe("passed");
    expect(summary.levels["melody-major-5"]?.open).toBe(false);
    expect(summary.levels["melody-major-6"]?.status).toBe("open");
    expect(summary.levels["melody-major-6"]?.open).toBe(true);
    expect(summary.levels["melody-minor-2"]?.status).toBe("locked");

    // Continue picks the first open, unpassed level in the most recently practised skill.
    expect(summary.continueLevelId).toBe("melody-major-2");
    expect(summary.skills["melody-major"]?.openLevelIds).toEqual([
      "melody-major-1",
      "melody-major-2",
      "melody-major-5",
      "melody-major-6",
    ]);
  });

  it("picks Continue from the most recently practised skill (by answeredAtMs) and falls back to its last level when all are passed", () => {
    const majorPass = sessionAttempts({
      levelId: "melody-major-1",
      sessionId: "maj-1",
      localDate: "2026-12-03",
      startMs: 1_000,
    });
    const dorian1 = sessionAttempts({
      levelId: "melody-dorian-1",
      sessionId: "dor-1",
      localDate: "2026-12-03",
      startMs: 50_000,
    });
    const dorian2 = sessionAttempts({
      levelId: "melody-dorian-2",
      sessionId: "dor-2",
      localDate: "2026-12-03",
      startMs: 100_000,
    });
    const dorian3 = sessionAttempts({
      levelId: "melody-dorian-3",
      sessionId: "dor-3",
      localDate: "2026-12-03",
      startMs: 150_000,
    });

    // Pass out of chronological order to verify order-independence.
    const partialDorian = summarizeLearning({
      attempts: [...dorian1, ...majorPass],
      today: "2026-12-03",
    });
    expect(partialDorian.continueLevelId).toBe("melody-dorian-2");

    const allDorianPassed = summarizeLearning({
      attempts: [...dorian3, ...majorPass, ...dorian2, ...dorian1],
      today: "2026-12-03",
    });
    expect(allDorianPassed.continueLevelId).toBe("melody-dorian-3");
  });

  it("falls back to the first skill's first open unpassed level when attempts are only for retired levels", () => {
    const retiredOnly = [
      attempt({
        levelId: "old-retired-level",
        sessionId: null,
        localDate: "2026-12-03",
      }),
    ];
    const summary = summarizeLearning({
      attempts: retiredOnly,
      today: "2026-12-03",
    });
    expect(summary.continueLevelId).toBe("melody-major-1");
  });

  it("preserves input order as a deterministic tie-breaker when two attempts share answeredAtMs", () => {
    const tiedMs = 1_796_200_000_000;
    const summary = summarizeLearning({
      attempts: [
        attempt({
          levelId: "melody-major-1",
          sessionId: null,
          answeredAtMs: tiedMs,
        }),
        attempt({
          exercise: "harmony",
          levelId: "harmony-major-1",
          sessionId: null,
          answeredAtMs: tiedMs,
          items: [item("I")],
        }),
      ],
      today: "2026-12-03",
    });
    expect(summary.continueLevelId).toBe("harmony-major-1");
  });
});

describe("Rule 6: XP (total and today)", () => {
  it("awards 1 per right item, 5 per finished session, and 10 once on first pass, split accurately by localDate", () => {
    // Yesterday: finish level 1 scoring 8/10 -> 8 + 5 + 10 = 23 XP
    const day1 = sessionAttempts({
      levelId: "melody-major-1",
      sessionId: "xp-1",
      localDate: "2026-12-02",
      startMs: 1_000,
      itemsFor: (index) => [item("1", index < 8 ? "1" : "2")],
    });
    // Today: finish level 1 again scoring 10/10 -> 10 + 5 + 0 = 15 XP
    const day2Repeat = sessionAttempts({
      levelId: "melody-major-1",
      sessionId: "xp-2",
      localDate: "2026-12-03",
      startMs: 100_000,
    });
    // Midnight-crossing session on level 2: 5 right yesterday, 5 right today (passes level 2 today)
    // Yesterday items: +5; Today items: +5, session: +5, first-pass: +10 -> +20 today
    const midnightStart = sessionAttempts({
      levelId: "melody-major-2",
      sessionId: "xp-midnight",
      localDate: "2026-12-02",
      count: 5,
      startMs: 50_000,
    });
    const midnightEnd = sessionAttempts({
      levelId: "melody-major-2",
      sessionId: "xp-midnight",
      localDate: "2026-12-03",
      count: 5,
      startMs: 200_000,
    });

    const summary = summarizeLearning({
      attempts: [...day1, ...day2Repeat, ...midnightStart, ...midnightEnd],
      today: "2026-12-03",
    });

    expect(summary.totalXp).toBe(23 + 15 + 25);
    expect(summary.xpToday).toBe(15 + 20);
  });
});

describe("Rule 7, 8 & 9: Streaks and daily goal", () => {
  it("counts a streak ending yesterday as still active today, and resets to 0 after a missed day", () => {
    const day1 = sessionAttempts({
      sessionId: "s-1",
      localDate: "2026-12-01",
      startMs: 1_000,
    });
    const day2 = sessionAttempts({
      sessionId: "s-2",
      localDate: "2026-12-02",
      startMs: 20_000,
    });

    // On Dec 2 (today practised): streak is 2.
    expect(
      summarizeLearning({ attempts: [...day1, ...day2], today: "2026-12-02" }),
    ).toMatchObject({ currentStreak: 2, longestStreak: 2 });

    // On Dec 3 (yesterday practised, today not yet): streak is STILL 2.
    expect(
      summarizeLearning({ attempts: [...day1, ...day2], today: "2026-12-03" }),
    ).toMatchObject({ currentStreak: 2, longestStreak: 2 });

    // On Dec 4 (last practised 2 days ago): current streak is 0, longest stays 2.
    expect(
      summarizeLearning({ attempts: [...day1, ...day2], today: "2026-12-04" }),
    ).toMatchObject({ currentStreak: 0, longestStreak: 2 });
  });

  it("assigns a session spanning midnight to the localDate of its last attempt", () => {
    const beforeMidnight = sessionAttempts({
      sessionId: "cross",
      localDate: "2026-12-02",
      count: 9,
      startMs: 1_000,
    });
    const afterMidnight = attempt({
      sessionId: "cross",
      localDate: "2026-12-03",
      answeredAtMs: 50_000,
    });

    const summary = summarizeLearning({
      attempts: [...beforeMidnight, afterMidnight],
      today: "2026-12-03",
    });
    expect(summary.currentStreak).toBe(1);
    expect(summary.dailyGoal.sessionsToday).toBe(1);
  });

  it("tracks longest streak separately from current streak and deduplicates multiple sessions on one day", () => {
    const attempts = [
      // Historical 4-day streak: Nov 10..13 (with two sessions on Nov 11)
      ...sessionAttempts({ sessionId: "h1", localDate: "2026-11-10" }),
      ...sessionAttempts({ sessionId: "h2a", localDate: "2026-11-11" }),
      ...sessionAttempts({ sessionId: "h2b", localDate: "2026-11-11" }),
      ...sessionAttempts({ sessionId: "h3", localDate: "2026-11-12" }),
      ...sessionAttempts({ sessionId: "h4", localDate: "2026-11-13" }),
      // Current 2-day streak: Dec 2..3 (with 2 sessions today, 1 level + 1 review)
      ...sessionAttempts({ sessionId: "c1", localDate: "2026-12-02" }),
      ...sessionAttempts({ sessionId: "c2", localDate: "2026-12-03" }),
      ...sessionAttempts({
        sessionId: "c3",
        sessionKind: "review",
        localDate: "2026-12-03",
      }),
    ];

    const goal2 = summarizeLearning({
      attempts,
      today: "2026-12-03",
      dailyGoal: 2,
    });
    expect(goal2.currentStreak).toBe(2);
    expect(goal2.longestStreak).toBe(4);
    expect(goal2.dailyGoal).toEqual({
      target: 2,
      sessionsToday: 2,
      met: true,
    });

    const goal3 = summarizeLearning({
      attempts,
      today: "2026-12-03",
      dailyGoal: 3,
    });
    expect(goal3.dailyGoal).toEqual({
      target: 3,
      sessionsToday: 2,
      met: false,
    });
  });
});

describe("Rule 10: Accuracy (30-day & all-time) and 8-week rolling strip", () => {
  it("includes today and today-29 in 30-day accuracy, excludes today-30 and future dates, while keeping all-time", () => {
    // today = 2026-12-03
    // today - 29 = 2026-11-04 (included in 30d)
    // today - 30 = 2026-11-03 (excluded from 30d, included in all-time)
    const attempts = [
      attempt({
        localDate: "2026-11-03", // 30 days ago -> outside 30d
        items: [item("1", "2"), item("3", "2")], // 0/2
      }),
      attempt({
        localDate: "2026-11-04", // 29 days ago -> inside 30d
        items: [item("1", "1"), item("3", "2")], // 1/2
      }),
      attempt({
        localDate: "2026-12-03", // today -> inside 30d
        items: [item("1", "1"), item("5", "5")], // 2/2
      }),
      attempt({
        localDate: "2026-12-04", // future date -> outside 30d window, inside all-time
        items: [item("1", "2")], // 0/1
      }),
    ];

    const summary = summarizeLearning({ attempts, today: "2026-12-03" });
    const skill = summary.skills["melody-major"];
    const level = summary.levels["melody-major-1"];

    // 30d: 3 of 4 right = 75%, 2 questions
    expect(skill?.accuracy30d).toEqual({
      itemsCorrect: 3,
      itemsTotal: 4,
      percent: 75,
    });
    expect(skill?.questionsAnswered30d).toBe(2);
    expect(level?.accuracy30d).toEqual({
      itemsCorrect: 3,
      itemsTotal: 4,
      percent: 75,
    });
    expect(level?.questionsAnswered30d).toBe(2);

    // All-time: 3 of 7 right = 42.857% -> 43%, 4 questions
    expect(skill?.accuracyAllTime).toEqual({
      itemsCorrect: 3,
      itemsTotal: 7,
      percent: 43,
    });
    expect(skill?.questionsAnsweredAllTime).toBe(4);
    expect(level?.accuracyAllTime).toEqual({
      itemsCorrect: 3,
      itemsTotal: 7,
      percent: 43,
    });
    expect(level?.questionsAnswered).toBe(4);
  });

  it("buckets attempts into 8 rolling 7-day windows ending today", () => {
    // today = 2026-12-03
    // Bucket 7: 2026-11-27..2026-12-03 (delta 0..6)
    // Bucket 6: 2026-11-20..2026-11-26 (delta 7..13)
    // Bucket 0: 2026-10-09..2026-10-15 (delta 49..55)
    // Excluded: 2026-10-08 (delta 56) and 2026-12-04 (delta -1)
    const attempts = [
      attempt({ localDate: "2026-10-08", items: [item("1", "2")] }),
      attempt({
        localDate: "2026-10-09",
        items: [item("1", "1"), item("3", "2")],
      }), // Bucket 0: 1/2 = 50%
      attempt({ localDate: "2026-11-26", items: [item("1", "1")] }), // Bucket 6: 1/1 = 100%
      attempt({
        localDate: "2026-11-27",
        items: [item("1", "1"), item("3", "2")],
      }), // Bucket 7
      attempt({ localDate: "2026-12-03", items: [item("5", "5")] }), // Bucket 7: total 2/3 = 67%
      attempt({ localDate: "2026-12-04", items: [item("1", "2")] }),
    ];

    const summary = summarizeLearning({ attempts, today: "2026-12-03" });
    expect(summary.weeklyAccuracy[0]).toEqual({
      startDate: "2026-10-09",
      endDate: "2026-10-15",
      itemsCorrect: 1,
      itemsTotal: 2,
      percent: 50,
    });
    expect(summary.weeklyAccuracy[1]?.percent).toBeNull();
    expect(summary.weeklyAccuracy[6]).toEqual({
      startDate: "2026-11-20",
      endDate: "2026-11-26",
      itemsCorrect: 1,
      itemsTotal: 1,
      percent: 100,
    });
    expect(summary.weeklyAccuracy[7]).toEqual({
      startDate: "2026-11-27",
      endDate: "2026-12-03",
      itemsCorrect: 2,
      itemsTotal: 3,
      percent: 67,
    });
  });
});

describe("Rule 11 & 12: Mix-ups (last 300 items, vocabulary ties, top 5) and Review availability", () => {
  it("uses only the skill's last 300 items and breaks ties in skill vocabulary order (not alphabetical)", () => {
    // 10 old mistakes at items 0..9 in harmony-major that get pushed out by 300 newer items.
    const oldMistakes = Array.from({ length: 10 }, (_, index) =>
      attempt({
        exercise: "harmony",
        levelId: "harmony-major-4",
        sessionId: "old",
        answeredAtMs: 1_000 + index * 100,
        items: [item("iii", "vi")],
      }),
    );

    // 300 newer items: include 6 distinct mix-up pairs to test frequency,
    // vocabulary tie-break (I, ii, iii, IV, V, vi), and top-5 cap.
    const newerMistakePairs: Array<[string, string, number]> = [
      ["IV", "V", 3], // #1 by count (3)
      ["IV", "ii", 2], // tied at 2 (asked=IV index 3)
      ["ii", "IV", 2], // tied at 2 (asked=ii index 1 -> MUST come before IV, even though "IV" < "ii" in ASCII!)
      ["ii", "I", 2], // tied at 2 (asked=ii index 1, given=I index 0 -> comes before ii->IV)
      ["I", "V", 1], // #5 (count 1)
      ["vi", "I", 1], // #6 (count 1 -> cut off by top 5 limit)
    ];

    const mistakeItems = newerMistakePairs.flatMap(([asked, given, count]) =>
      Array.from({ length: count }, () => item(asked, given)),
    );
    const fillerCount = 300 - mistakeItems.length;
    const fillerItems = Array.from({ length: fillerCount }, () => item("I"));

    const newerAttempts = [
      attempt({
        exercise: "harmony",
        levelId: "harmony-major-4",
        sessionId: "new-1",
        answeredAtMs: 50_000,
        items: mistakeItems,
      }),
      attempt({
        exercise: "harmony",
        levelId: "harmony-major-4",
        sessionId: "new-2",
        answeredAtMs: 60_000,
        items: fillerItems,
      }),
    ];

    const summary = summarizeLearning({
      attempts: [...oldMistakes, ...newerAttempts],
      today: "2026-12-03",
    });

    // Old iii->vi mistakes were pushed out of the 300-item window.
    expect(summary.skills["harmony-major"]?.topMixUps).toEqual([
      { asked: "IV", given: "V", count: 3 },
      { asked: "ii", given: "I", count: 2 },
      { asked: "ii", given: "IV", count: 2 },
      { asked: "IV", given: "ii", count: 2 },
      { asked: "I", given: "V", count: 1 },
    ]);
  });

  it("orders unknown/retired answer strings deterministically after known vocabulary answers", () => {
    const firstLevel = elementAt(elementAt(SKILLS, 0).levels, 0);
    const customSkill: Skill = {
      id: "melody-major",
      name: "Empty",
      shortName: "Empty",
      levels: [firstLevel],
    };
    const attempts = [
      attempt({
        levelId: "melody-major-1",
        items: [
          item("b9", "1"),
          item("#4", "1"),
          item("1", "#4"),
          item("1", "b9"),
          item("b9", "#4"),
        ],
      }),
    ];

    const summary = summarizeLearning({
      attempts,
      skills: [customSkill],
      today: "2026-12-03",
    });
    // Known asked "1" comes first (given "#4" < "b9" lexicographically), then unknown asked "#4" < "b9".
    expect(summary.skills["melody-major"]?.topMixUps).toEqual([
      { asked: "1", given: "#4", count: 1 },
      { asked: "1", given: "b9", count: 1 },
      { asked: "#4", given: "1", count: 1 },
      { asked: "b9", given: "1", count: 1 },
      { asked: "b9", given: "#4", count: 1 },
    ]);
  });

  it("handles a synthetic skill with zero levels gracefully", () => {
    const emptySkill: Skill = {
      id: "melody-major",
      name: "Empty",
      shortName: "Empty",
      levels: [],
    };
    const summary = summarizeLearning({
      attempts: [],
      skills: [emptySkill],
      today: "2026-12-03",
    });
    expect(summary.skills["melody-major"]?.openLevelIds).toEqual([]);
    expect(summary.continueLevelId).toBe("");
  });

  it("unlocks review at exactly 50 items answered in that skill, independently per skill", () => {
    // 49 items in melody-major -> false
    const fortyNine = Array.from({ length: 49 }, (_, index) =>
      attempt({
        levelId: "melody-major-1",
        sessionId: null,
        answeredAtMs: 1_000 + index * 100,
      }),
    );
    const beforeThreshold = summarizeLearning({
      attempts: fortyNine,
      today: "2026-12-03",
    });
    expect(beforeThreshold.skills["melody-major"]?.itemsAnsweredAllTime).toBe(
      49,
    );
    expect(beforeThreshold.skills["melody-major"]?.reviewAvailable).toBe(false);

    // 50th item in melody-major -> true; melody-minor stays false
    const fiftieth = attempt({
      levelId: "melody-major-1",
      sessionId: null,
      answeredAtMs: 100_000,
    });
    const atThreshold = summarizeLearning({
      attempts: [...fortyNine, fiftieth],
      today: "2026-12-03",
    });
    expect(atThreshold.skills["melody-major"]?.itemsAnsweredAllTime).toBe(50);
    expect(atThreshold.skills["melody-major"]?.reviewAvailable).toBe(true);
    expect(atThreshold.skills["melody-minor"]?.reviewAvailable).toBe(false);
  });
});

describe("summarizeSessionOutcome", () => {
  it("breaks down XP and reports streak-day extension only on the first session finished today", () => {
    // Yesterday: 1 finished session on melody-major-1 (scoring 70%, did not pass).
    const yesterday = sessionAttempts({
      sessionId: "y-1",
      localDate: "2026-12-02",
      startMs: 1_000,
      itemsFor: (index) => [item("1", index < 7 ? "1" : "2")],
    });
    // Today session 1: passes melody-major-1 with 8/10 (80%).
    const todayFirst = sessionAttempts({
      sessionId: "t-1",
      localDate: "2026-12-03",
      startMs: 50_000,
      itemsFor: (index) => [item("1", index < 8 ? "1" : "2")],
    });

    const outcome1 = summarizeSessionOutcome({
      attempts: [...yesterday, ...todayFirst],
      sessionId: "t-1",
      today: "2026-12-03",
      dailyGoal: 2,
    });
    expect(outcome1).toEqual({
      sessionId: "t-1",
      sessionKind: "level",
      finished: true,
      itemXp: 8,
      sessionXp: 5,
      firstPassXp: 10,
      totalXp: 23,
      newlyPassed: true,
      countedStreakDay: true,
      currentStreak: 2,
      dailyGoal: { target: 2, sessionsToday: 1, met: false },
    });

    // Today session 2: passes melody-major-1 again with 9/10 -> no first-pass bonus, no second streak toast.
    const todaySecond = sessionAttempts({
      sessionId: "t-2",
      localDate: "2026-12-03",
      startMs: 100_000,
      itemsFor: (index) => [item("1", index < 9 ? "1" : "2")],
    });

    const outcome2 = summarizeSessionOutcome({
      attempts: [...yesterday, ...todayFirst, ...todaySecond],
      sessionId: "t-2",
      today: "2026-12-03",
      dailyGoal: 2,
    });
    expect(outcome2).toEqual({
      sessionId: "t-2",
      sessionKind: "level",
      finished: true,
      itemXp: 9,
      sessionXp: 5,
      firstPassXp: 0,
      totalXp: 14,
      newlyPassed: false,
      countedStreakDay: false,
      currentStreak: 2,
      dailyGoal: { target: 2, sessionsToday: 2, met: true },
    });
  });

  it("handles a finished review session and an unfinished or missing sessionId", () => {
    const review = sessionAttempts({
      sessionId: "rev-1",
      sessionKind: "review",
      localDate: "2026-12-03",
      itemsFor: (index) => [item("1", index < 7 ? "1" : "2")],
    });

    const reviewOutcome = summarizeSessionOutcome({
      attempts: review,
      sessionId: "rev-1",
      today: "2026-12-03",
    });
    expect(reviewOutcome).toEqual({
      sessionId: "rev-1",
      sessionKind: "review",
      finished: true,
      itemXp: 7,
      sessionXp: 5,
      firstPassXp: 0,
      totalXp: 12,
      newlyPassed: false,
      countedStreakDay: true,
      currentStreak: 1,
      dailyGoal: { target: 1, sessionsToday: 1, met: true },
    });

    const unfinished = summarizeSessionOutcome({
      attempts: review.slice(0, 4),
      sessionId: "rev-1",
      today: "2026-12-03",
    });
    expect(unfinished.finished).toBe(false);
    expect(unfinished.sessionXp).toBe(0);
    expect(unfinished.firstPassXp).toBe(0);
    expect(unfinished.totalXp).toBe(4);
    expect(unfinished.countedStreakDay).toBe(false);

    const missing = summarizeSessionOutcome({
      attempts: review,
      sessionId: "does-not-exist",
      today: "2026-12-03",
    });
    expect(missing.finished).toBe(false);
    expect(missing.sessionKind).toBe("level");
    expect(missing.totalXp).toBe(0);
  });
});
