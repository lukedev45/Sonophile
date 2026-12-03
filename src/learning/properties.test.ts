import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { LEVELS, SKILLS } from "@/exercises";
import { elementAt } from "@/theory";
import {
  addDays,
  type DailyGoal,
  DAILY_GOAL_OPTIONS,
  diffDays,
  type LearningAttempt,
  type LearningAttemptItem,
  summarizeLearning,
  summarizeSessionOutcome,
  WEEKLY_STRIP_WEEKS,
} from "./index";

const BASE_TODAY = "2026-12-03";
const LEVEL_IDS = LEVELS.map((level) => level.id);
const SESSION_IDS: readonly (string | null)[] = [
  null,
  "s1",
  "s2",
  "s3",
  "s4",
  "s5",
  "s6",
];

type AttemptSpec = Readonly<{
  levelId: string;
  sessionId: string | null;
  sessionKind: "level" | "review";
  dayOffset: number;
  items: readonly LearningAttemptItem[];
}>;

type SessionBlock = Readonly<{
  levelId: string;
  sessionKind: "level" | "review";
  dayOffset: number;
  length: number;
  passLike: boolean;
}>;

const itemArb: fc.Arbitrary<LearningAttemptItem> = fc
  .tuple(
    fc.constantFrom("1", "2", "3", "4", "5", "6", "7", "I", "IV", "V"),
    fc.constantFrom("1", "2", "3", "4", "5", "6", "7", "I", "IV", "V"),
    fc.boolean(),
  )
  .map(([asked, given, correct]) => ({
    asked,
    given: correct ? asked : given === asked ? "2" : given,
    correct,
  }));

const attemptSpecArb: fc.Arbitrary<AttemptSpec> = fc.record({
  levelId: fc.constantFrom(...LEVEL_IDS),
  sessionId: fc.constantFrom(...SESSION_IDS),
  sessionKind: fc.constantFrom<"level" | "review">("level", "review"),
  dayOffset: fc.integer({ min: -70, max: 2 }),
  items: fc.array(itemArb, { minLength: 1, maxLength: 4 }),
});

function materializeAttempts(specs: readonly AttemptSpec[]): LearningAttempt[] {
  return specs.map((spec, index) => {
    const level = LEVELS.find((candidate) => candidate.id === spec.levelId);
    return {
      exercise: level?.exercise ?? "melody",
      levelId: spec.levelId,
      sessionId: spec.sessionId,
      sessionKind: spec.sessionKind,
      localDate: addDays(BASE_TODAY, spec.dayOffset),
      answeredAtMs: 1_796_000_000_000 + index * 1_000,
      items: spec.items,
    };
  });
}

// Generates realistic histories with complete 10-question sessions so passing,
// unlocks and multi-day streaks are exercised thoroughly.
const sessionBlockArb: fc.Arbitrary<SessionBlock> = fc.record({
  levelId: fc.constantFrom(...LEVEL_IDS),
  sessionKind: fc.constantFrom<"level" | "review">("level", "review"),
  dayOffset: fc.integer({ min: -40, max: 0 }),
  length: fc.constantFrom(1, 5, 9, 10, 11),
  passLike: fc.boolean(),
});

function materializeHistory(
  blocks: readonly SessionBlock[],
): LearningAttempt[] {
  let cursorMs = 1_795_000_000_000;
  const attempts: LearningAttempt[] = [];
  blocks.forEach((block, blockIndex) => {
    const level = LEVELS.find((candidate) => candidate.id === block.levelId);
    const exercise = level?.exercise ?? "melody";
    const sessionId = `block-${blockIndex}`;
    const localDate = addDays(BASE_TODAY, block.dayOffset);
    for (let i = 0; i < block.length; i += 1) {
      cursorMs += 1_000;
      const right = block.passLike ? i < 9 : i < 4;
      const asked = exercise === "harmony" ? "I" : "1";
      const wrong = exercise === "harmony" ? "V" : "2";
      attempts.push({
        exercise,
        levelId: block.levelId,
        sessionId,
        sessionKind: block.sessionKind,
        localDate,
        answeredAtMs: cursorMs,
        items: [
          {
            asked,
            given: right ? asked : wrong,
            correct: right,
          },
        ],
      });
    }
  });
  return attempts;
}

const dailyGoalArb: fc.Arbitrary<DailyGoal> = fc.constantFrom(
  ...DAILY_GOAL_OPTIONS,
);

describe("learning rules properties", () => {
  it("adding a later attempt never lowers XP, never un-passes a level, and never lowers best score or finished sessions", () => {
    fc.assert(
      fc.property(
        fc.array(sessionBlockArb, { maxLength: 12 }),
        attemptSpecArb,
        dailyGoalArb,
        (blocks, extraSpec, dailyGoal) => {
          const base = materializeHistory(blocks);
          const extraLevel = LEVELS.find(
            (candidate) => candidate.id === extraSpec.levelId,
          );
          const lastMs = base.at(-1)?.answeredAtMs ?? 1_795_000_000_000;
          const appended: LearningAttempt = {
            exercise: extraLevel?.exercise ?? "melody",
            levelId: extraSpec.levelId,
            sessionId: extraSpec.sessionId,
            sessionKind: extraSpec.sessionKind,
            localDate: addDays(BASE_TODAY, extraSpec.dayOffset),
            answeredAtMs: lastMs + 1_000,
            items: extraSpec.items,
          };

          const before = summarizeLearning({
            attempts: base,
            today: BASE_TODAY,
            dailyGoal,
          });
          const after = summarizeLearning({
            attempts: [...base, appended],
            today: BASE_TODAY,
            dailyGoal,
          });

          expect(after.totalXp).toBeGreaterThanOrEqual(before.totalXp);
          for (const level of LEVELS) {
            const prev = before.levels[level.id];
            const next = after.levels[level.id];
            if (prev === undefined || next === undefined) {
              throw new Error(`Missing level summary for ${level.id}`);
            }
            if (prev.passed) {
              expect(next.passed).toBe(true);
            }
            expect(next.sessionsFinished).toBeGreaterThanOrEqual(
              prev.sessionsFinished,
            );
            if (prev.bestSessionScore !== null) {
              expect(next.bestSessionScore).not.toBeNull();
              expect(next.bestSessionScore ?? 0).toBeGreaterThanOrEqual(
                prev.bestSessionScore,
              );
            }
          }
        },
      ),
    );
  });

  it("keeps currentStreak <= longestStreak <= distinct days practised", () => {
    fc.assert(
      fc.property(
        fc.array(sessionBlockArb, { maxLength: 20 }),
        dailyGoalArb,
        (blocks, dailyGoal) => {
          const attempts = materializeHistory(blocks);
          const summary = summarizeLearning({
            attempts,
            today: BASE_TODAY,
            dailyGoal,
          });
          const distinctDaysPractised = new Set(
            attempts.map((a) => a.localDate),
          ).size;

          expect(summary.currentStreak).toBeGreaterThanOrEqual(0);
          expect(summary.currentStreak).toBeLessThanOrEqual(
            summary.longestStreak,
          );
          expect(summary.longestStreak).toBeLessThanOrEqual(
            distinctDaysPractised,
          );
        },
      ),
    );
  });

  it("never opens a level before the level before it in the same skill is passed", () => {
    fc.assert(
      fc.property(fc.array(sessionBlockArb, { maxLength: 20 }), (blocks) => {
        const attempts = materializeHistory(blocks);
        const summary = summarizeLearning({ attempts, today: BASE_TODAY });

        for (const skill of SKILLS) {
          skill.levels.forEach((level, index) => {
            const current = summary.levels[level.id];
            if (current === undefined) {
              throw new Error(`Missing level summary for ${level.id}`);
            }
            if (index === 0) {
              expect(current.open).toBe(true);
              expect(current.status).not.toBe("locked");
            } else {
              const previousLevel = elementAt(skill.levels, index - 1);
              const previous = summary.levels[previousLevel.id];
              if (previous === undefined) {
                throw new Error(
                  `Missing level summary for ${previousLevel.id}`,
                );
              }
              expect(current.open).toBe(previous.passed);
              if (current.open) {
                expect(previous.passed).toBe(true);
              }
            }
          });
        }
      }),
    );
  });

  it("is independent of input attempt array order when timestamps are distinct", () => {
    fc.assert(
      fc.property(
        fc.array(attemptSpecArb, { maxLength: 40 }),
        dailyGoalArb,
        (specs, dailyGoal) => {
          const ordered = materializeAttempts(specs);
          const reversed = [...ordered].reverse();

          const fromOrdered = summarizeLearning({
            attempts: ordered,
            today: BASE_TODAY,
            dailyGoal,
          });
          const fromReversed = summarizeLearning({
            attempts: reversed,
            today: BASE_TODAY,
            dailyGoal,
          });

          expect(fromReversed).toEqual(fromOrdered);
        },
      ),
    );
  });

  it("ensures session outcome XP equals the exact delta in total XP and accuracy bounds hold", () => {
    fc.assert(
      fc.property(
        fc.array(sessionBlockArb, { minLength: 1, maxLength: 12 }),
        dailyGoalArb,
        (blocks, dailyGoal) => {
          const attempts = materializeHistory(blocks);
          const lastSessionId = `block-${blocks.length - 1}`;
          const beforeAttempts = attempts.filter(
            (a) => a.sessionId !== lastSessionId,
          );

          const before = summarizeLearning({
            attempts: beforeAttempts,
            today: BASE_TODAY,
            dailyGoal,
          });
          const after = summarizeLearning({
            attempts,
            today: BASE_TODAY,
            dailyGoal,
          });
          const outcome = summarizeSessionOutcome({
            attempts,
            sessionId: lastSessionId,
            today: BASE_TODAY,
            dailyGoal,
          });

          expect(outcome.totalXp).toBe(after.totalXp - before.totalXp);
          expect(outcome.itemXp + outcome.sessionXp + outcome.firstPassXp).toBe(
            outcome.totalXp,
          );

          // 8-week rolling strip invariants
          expect(after.weeklyAccuracy).toHaveLength(WEEKLY_STRIP_WEEKS);
          expect(after.weeklyAccuracy.at(-1)?.endDate).toBe(BASE_TODAY);
          after.weeklyAccuracy.forEach((bucket, index) => {
            expect(diffDays(bucket.endDate, bucket.startDate)).toBe(6);
            expect(bucket.itemsCorrect).toBeLessThanOrEqual(bucket.itemsTotal);
            if (bucket.percent !== null) {
              expect(bucket.percent).toBeGreaterThanOrEqual(0);
              expect(bucket.percent).toBeLessThanOrEqual(100);
            }
            if (index > 0) {
              const prev = elementAt(after.weeklyAccuracy, index - 1);
              expect(diffDays(bucket.startDate, prev.endDate)).toBe(1);
            }
          });
        },
      ),
    );
  });
});
