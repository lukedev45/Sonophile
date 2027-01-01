import { describe, expect, it } from "vitest";
import {
  type ExerciseQuestion,
  type Level,
  levelById,
  questionForLevel,
  type Skill,
  SKILLS,
} from "@/exercises";
import { MAX_SEED } from "@/theory";
import {
  MIXUP_WINDOW_ITEMS,
  REVIEW_MAX_SEEDS_PER_QUESTION,
  REVIEW_SESSION_LENGTH,
} from "./constants";
import {
  askableAnswersForLevel,
  reviewAnswerWeight,
  selectReviewQuestions,
} from "./review";
import type { LearningAttempt, LearningAttemptItem } from "./types";

function makeAttempt(
  levelId: string,
  items: readonly LearningAttemptItem[],
  answeredAtMs: number,
  exercise: "melody" | "harmony" = "melody",
): LearningAttempt {
  return {
    exercise,
    levelId,
    sessionId: "sess-1",
    sessionKind: "level",
    localDate: "2026-12-03",
    answeredAtMs,
    items,
  };
}

describe("askableAnswersForLevel", () => {
  it("uses a melody level's degree recipe rather than all seven buttons", () => {
    expect(askableAnswersForLevel(levelById("melody-major-1"))).toEqual([
      "1",
      "3",
      "5",
    ]);
    expect(askableAnswersForLevel(levelById("melody-major-2"))).toEqual([
      "1",
      "2",
      "3",
      "4",
      "5",
    ]);
    expect(askableAnswersForLevel(levelById("melody-minor-1"))).toEqual([
      "1",
      "b3",
      "5",
    ]);
  });

  it("uses a harmony level's chord recipe in scale order", () => {
    expect(askableAnswersForLevel(levelById("harmony-major-1"))).toEqual([
      "I",
      "IV",
      "V",
    ]);
    expect(askableAnswersForLevel(levelById("harmony-major-4"))).toEqual([
      "I",
      "ii",
      "iii",
      "IV",
      "V",
      "vi",
    ]);
    expect(askableAnswersForLevel(levelById("harmony-minor-4"))).toEqual([
      "i",
      "bIII",
      "iv",
      "V",
      "bVI",
      "bVII",
    ]);
  });
});

describe("reviewAnswerWeight", () => {
  it("scales (wrong + 1) / (asked + 2) with half-up integer rounding and never hits zero", () => {
    expect(reviewAnswerWeight(0, 1)).toBe(3333);
    expect(reviewAnswerWeight(1, 1)).toBe(6667);
    expect(reviewAnswerWeight(0, 300)).toBe(33);
    expect(reviewAnswerWeight(300, 300)).toBe(9967);
    expect(reviewAnswerWeight(5, 10)).toBeGreaterThan(
      reviewAnswerWeight(0, 10),
    );
  });
});

describe("selectReviewQuestions", () => {
  it("is deterministic for the same attempts, skill, open levels and review seed", () => {
    const attempts = Array.from({ length: 60 }, (_, index) =>
      makeAttempt(
        "melody-major-2",
        [
          {
            asked: String((index % 5) + 1),
            given: index % 5 === 3 ? "5" : String((index % 5) + 1),
            correct: index % 5 !== 3,
          },
        ],
        1000 + index,
      ),
    );

    const first = selectReviewQuestions({
      attempts,
      skillId: "melody-major",
      openLevelIds: ["melody-major-1", "melody-major-2"],
      reviewSeed: 2026,
    });
    const second = selectReviewQuestions({
      attempts,
      skillId: "melody-major",
      openLevelIds: ["melody-major-1", "melody-major-2"],
      reviewSeed: 2026,
    });

    expect(first).toHaveLength(REVIEW_SESSION_LENGTH);
    expect(second).toEqual(first);
    for (const spec of first) {
      expect(spec.seed).toBeGreaterThanOrEqual(0);
      expect(spec.seed).toBeLessThanOrEqual(MAX_SEED);
      const q = questionForLevel(levelById(spec.levelId), spec.seed);
      expect(q.answers).toContain(spec.target);
    }
  });

  it("weights targets towards answers missed most often (4 answered as 5)", () => {
    // 60 items across 1..5 (12 each). Only degree 4 is missed (every time, as 5).
    const attempts = Array.from({ length: 60 }, (_, index) => {
      const asked = String((index % 5) + 1);
      const wrong = asked === "4";
      return makeAttempt(
        "melody-major-2",
        [{ asked, given: wrong ? "5" : asked, correct: !wrong }],
        1000 + index,
      );
    });

    const targetCounts = new Map<string, number>();
    for (let seed = 1; seed <= 25; seed += 1) {
      const specs = selectReviewQuestions({
        attempts,
        skillId: "melody-major",
        openLevelIds: ["melody-major-1", "melody-major-2"],
        reviewSeed: seed,
      });
      for (const spec of specs) {
        targetCounts.set(spec.target, (targetCounts.get(spec.target) ?? 0) + 1);
        // Degree 4 can only be asked by level 2, never level 1 (1, 3, 5).
        if (spec.target === "4") {
          expect(spec.levelId).toBe("melody-major-2");
        }
      }
    }

    const fours = targetCounts.get("4") ?? 0;
    for (const other of ["1", "2", "3", "5"]) {
      expect(fours).toBeGreaterThan(targetCounts.get(other) ?? 0);
    }
  });

  it("considers only the skill's last 300 items in chronological order", () => {
    // Older 100 attempts miss degree 2; newer 300 attempts only ask 1, 3, 5 cleanly
    // except degree 5 missed every time.
    const older = Array.from({ length: 100 }, (_, i) =>
      makeAttempt(
        "melody-major-2",
        [{ asked: "2", given: "3", correct: false }],
        i,
      ),
    );
    const recent = Array.from({ length: MIXUP_WINDOW_ITEMS }, (_, i) => {
      const asked = i % 3 === 0 ? "5" : i % 3 === 1 ? "1" : "3";
      return makeAttempt(
        "melody-major-1",
        [{ asked, given: asked === "5" ? "4" : asked, correct: asked !== "5" }],
        10_000 + i,
      );
    });

    // Pass out of chronological order, including tied timestamps, to verify
    // stable chronological sorting before slicing.
    const specs = selectReviewQuestions({
      attempts: [
        ...recent,
        makeAttempt(
          "melody-major-1",
          [{ asked: "1", given: "1", correct: true }],
          10_000,
        ),
        ...older,
      ],
      skillId: "melody-major",
      openLevelIds: ["melody-major-1", "melody-major-2"],
      reviewSeed: 99,
    });

    // Degree 2 fell outside the last 300 items, so it must never be selected.
    expect(specs.every((spec) => spec.target !== "2")).toBe(true);
  });

  it("only chooses open levels whose chord recipe includes the target", () => {
    const attempts = Array.from({ length: 50 }, (_, index) =>
      makeAttempt(
        "harmony-major-4",
        [{ asked: "vi", given: "I", correct: false }],
        1000 + index,
        "harmony",
      ),
    );

    const specs = selectReviewQuestions({
      attempts,
      skillId: "harmony-major",
      openLevelIds: ["harmony-major-1", "harmony-major-4"],
      reviewSeed: 77,
    });

    expect(specs).toHaveLength(REVIEW_SESSION_LENGTH);
    for (const spec of specs) {
      expect(spec.target).toBe("vi");
      // harmony-major-1 only has I, IV, V, so it must never be picked for vi.
      expect(spec.levelId).toBe("harmony-major-4");
      const q = questionForLevel(levelById(spec.levelId), spec.seed);
      expect(q.answers).toContain("vi");
    }
  });

  it("caps question generation at 2,000 calls and falls back to the starting seed", () => {
    const attempts = [
      makeAttempt(
        "melody-major-1",
        [{ asked: "3", given: "5", correct: false }],
        1,
      ),
    ];
    let generations = 0;
    const neverMatches = (level: Level, seed: number): ExerciseQuestion => {
      generations += 1;
      const base = questionForLevel(level, seed);
      return {
        ...base,
        answers: ["1"],
      } as ExerciseQuestion;
    };

    const specs = selectReviewQuestions({
      attempts,
      skillId: "melody-major",
      openLevelIds: ["melody-major-1"],
      reviewSeed: 1234,
      generateQuestion: neverMatches,
    });

    expect(specs).toHaveLength(REVIEW_SESSION_LENGTH);
    expect(generations).toBe(
      REVIEW_SESSION_LENGTH * REVIEW_MAX_SEEDS_PER_QUESTION,
    );
    expect(generations).toBeLessThanOrEqual(2000);

    // Every fallback seed matches the first seed tried for that question.
    const firstTriedSeeds: number[] = [];
    let callIndex = 0;
    selectReviewQuestions({
      attempts,
      skillId: "melody-major",
      openLevelIds: ["melody-major-1"],
      reviewSeed: 1234,
      generateQuestion: (level, seed) => {
        if (callIndex % REVIEW_MAX_SEEDS_PER_QUESTION === 0) {
          firstTriedSeeds.push(seed);
        }
        callIndex += 1;
        const base = questionForLevel(level, seed);
        return { ...base, answers: ["1"] } as ExerciseQuestion;
      },
    });
    expect(specs.map((spec) => spec.seed)).toEqual(firstTriedSeeds);
  });

  it("falls back cleanly to level 1 and equal weights when attempts or open levels are empty", () => {
    const specs = selectReviewQuestions({
      attempts: [],
      skillId: "melody-major",
      openLevelIds: [],
      reviewSeed: 55,
    });

    expect(specs).toHaveLength(REVIEW_SESSION_LENGTH);
    for (const spec of specs) {
      expect(spec.levelId).toBe("melody-major-1");
      expect(["1", "3", "5"]).toContain(spec.target);
    }
  });

  it("throws a RangeError for an unknown skill or a skill with no levels", () => {
    expect(() =>
      selectReviewQuestions({
        attempts: [],
        skillId: "not-a-skill" as (typeof SKILLS)[number]["id"],
        openLevelIds: [],
        reviewSeed: 1,
      }),
    ).toThrow(RangeError);

    const emptySkill: Skill = {
      id: "melody-major",
      name: "Empty",
      shortName: "Empty",
      levels: [],
    };
    expect(() =>
      selectReviewQuestions({
        attempts: [],
        skillId: "melody-major",
        openLevelIds: [],
        reviewSeed: 1,
        skills: [emptySkill],
      }),
    ).toThrow(RangeError);
  });
});
