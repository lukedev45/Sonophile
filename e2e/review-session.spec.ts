import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { answerButtonLabel } from "@/app/practice/format-answer";
import { TEST_SESSION_SEED } from "@/app/test-mode";
import { makeQuestion, questionSeeds } from "@/exercises";
import { selectReviewQuestions } from "@/learning";
import {
  type Attempt,
  attemptToLearningAttempt,
  GUEST_PROGRESS_KEY,
  GUEST_SCHEMA_VERSION,
  guestProgressSchema,
} from "@/progress";
import { formatKey } from "@/theory";

// Seeds 50 melody-major attempts (5 passing sessions across level 1 and level 2)
// so weighted review unlocks and draws deterministically across open levels.
function seededMajorHistory(): Attempt[] {
  const attempts: Attempt[] = [];
  const sessions: readonly {
    levelId: string;
    seedBase: number;
    day: number;
  }[] = [
    { levelId: "melody-major-1", seedBase: 2000, day: 1 },
    { levelId: "melody-major-1", seedBase: 2100, day: 2 },
    { levelId: "melody-major-2", seedBase: 2200, day: 2 },
    { levelId: "melody-major-2", seedBase: 2300, day: 3 },
    { levelId: "melody-major-2", seedBase: 2400, day: 4 },
  ];

  for (const session of sessions) {
    const sessionId = randomUUID();
    const seeds = questionSeeds(session.seedBase, 10);
    seeds.forEach((seed, index) => {
      const question = makeQuestion(session.levelId, seed);
      if (question.exercise !== "melody") {
        throw new Error(`Expected melody question for ${session.levelId}`);
      }
      // Miss question 2 in each session (9/10 = 90%, still passing) so review
      // has real miss history to weight against.
      const wrong = index === 1;
      const items = question.items.map((item, position) => {
        const askedDegree = question.answers[position] ?? "1";
        const given = wrong ? (askedDegree === "3" ? "2" : "3") : askedDegree;
        return {
          position,
          asked: { degree: askedDegree, scalePosition: item.position },
          given,
          correct: given === askedDegree,
        };
      });
      attempts.push({
        id: randomUUID(),
        sessionId,
        sessionKind: "level",
        exercise: "melody",
        levelId: session.levelId,
        seed,
        generatorVersion: question.generatorVersion,
        key: formatKey(question.key),
        instrument: "piano",
        fullyCorrect: !wrong,
        responseTimeMs: 1100,
        cadenceReplays: 0,
        questionReplays: 0,
        answeredAt: new Date(
          Date.UTC(2026, 11, session.day, 10, index),
        ).toISOString(),
        timeZone: "UTC",
        items,
      });
    });
  }

  return attempts;
}

const WRONG_INDICES = new Set([2, 6]);

test("review stays locked until 50 items, then runs a full 10-question weighted review session", async ({
  page,
}) => {
  // Brand-new guest sees the 50-item gate on /practice/review/melody-major.
  await page.goto("/practice/review/melody-major");
  await expect(page.getByTestId("review-locked")).toBeVisible();
  await expect(page.getByText("Review unlocks at 50 items")).toBeVisible();

  const history = seededMajorHistory();
  const learningHistory = history.map((attempt) =>
    attemptToLearningAttempt(attempt, "UTC"),
  );
  const expectedSpecs = selectReviewQuestions({
    attempts: learningHistory,
    skillId: "melody-major",
    openLevelIds: ["melody-major-1", "melody-major-2", "melody-major-3"],
    reviewSeed: TEST_SESSION_SEED,
  });
  expect(expectedSpecs).toHaveLength(10);

  const expectedQuestions = expectedSpecs.map((spec) =>
    makeQuestion(spec.levelId, spec.seed),
  );
  const given = expectedQuestions.map((question, index) =>
    question.answers.map((answer) =>
      WRONG_INDICES.has(index) ? (answer === "1" ? "3" : "1") : answer,
    ),
  );

  await page.evaluate(
    ({ key, progress }) => {
      localStorage.setItem(key, JSON.stringify(progress));
    },
    {
      key: GUEST_PROGRESS_KEY,
      progress: {
        schemaVersion: GUEST_SCHEMA_VERSION,
        dailyGoal: 1,
        attempts: history,
        pendingUploads: [],
        declinedImportIds: [],
      },
    },
  );

  await page.goto("/practice");
  const majorSection = page.getByRole("region", { name: "Melody: major" });
  await majorSection.getByRole("link", { name: /^Review/ }).click();
  await expect(page).toHaveURL("/practice/review/melody-major");
  await expect(
    page.getByRole("heading", { name: "Melody: major review" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Start", exact: true }).click();

  for (const [index, answers] of given.entries()) {
    await expect(
      page.getByRole("heading", { name: `Question ${index + 1} of 10` }),
    ).toBeVisible();
    for (const answer of answers) {
      await page
        .getByRole("button", { name: answerButtonLabel(answer), exact: true })
        .click();
    }
    await expect(
      page.getByText(WRONG_INDICES.has(index) ? "0 of 1 right" : "All right!"),
    ).toBeVisible();
    await page
      .getByRole("button", {
        name: index === 9 ? "See results" : "Next question",
      })
      .click();
  }

  await expect(
    page.getByRole("heading", { name: "Session complete" }),
  ).toBeVisible();
  // 8 right items + 5 session XP, no first-pass bonus for reviews.
  await expect(page.getByTestId("session-xp-total")).toHaveText("+13 XP");

  await page.reload();
  const stored = await page.evaluate(
    (key) => localStorage.getItem(key),
    GUEST_PROGRESS_KEY,
  );
  const progress = guestProgressSchema.parse(JSON.parse(stored ?? "null"));
  const reviewAttempts = progress.attempts.filter(
    (attempt) => attempt.sessionKind === "review",
  );
  expect(reviewAttempts).toHaveLength(10);
  expect(
    reviewAttempts.map((attempt) => ({
      levelId: attempt.levelId,
      seed: attempt.seed,
      fullyCorrect: attempt.fullyCorrect,
    })),
  ).toEqual(
    expectedSpecs.map((spec, index) => ({
      levelId: spec.levelId,
      seed: spec.seed,
      fullyCorrect: !WRONG_INDICES.has(index),
    })),
  );
});
