import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { answerButtonLabel } from "@/app/practice/format-answer";
import { TEST_SESSION_SEED } from "@/app/test-mode";
import { levelById, makeQuestion, questionSeeds } from "@/exercises";
import {
  type Attempt,
  GUEST_PROGRESS_KEY,
  GUEST_SCHEMA_VERSION,
  guestProgressSchema,
} from "@/progress";
import { formatKey } from "@/theory";

// A guest finishes a three-chord progression session at harmony level 5, then
// reloads to check the summary numbers and stored version 2 harmony attempts.

const LEVEL = levelById("harmony-major-5");
const QUESTIONS = questionSeeds(TEST_SESSION_SEED, LEVEL.sessionLength).map(
  (seed) => makeQuestion(LEVEL.id, seed),
);

// Questions 3 and 7 get their last chord wrong on purpose (V answered IV, or
// any other chord answered V): 8 of 10 questions fully right, 28 of 30 chords
// right (93%).
const WRONG = new Set([2, 6]);
const GIVEN = QUESTIONS.map((question, index) =>
  question.answers.map((answer, chordIndex) =>
    WRONG.has(index) && chordIndex === question.answers.length - 1
      ? answer === "V"
        ? "IV"
        : "V"
      : answer,
  ),
);

// The mix-ups the summary should list, with their counts.
function expectedMixUps(): Map<string, number> {
  const counts = new Map<string, number>();
  QUESTIONS.forEach((question, index) => {
    question.answers.forEach((asked, item) => {
      const given = GIVEN[index]?.[item];
      if (given === undefined || given === asked) return;
      const line = `Asked ${asked}, answered ${given}`;
      counts.set(line, (counts.get(line) ?? 0) + 1);
    });
  });
  return counts;
}

// Builds passing level sessions for harmony-major-1..4 so level 5 is unlocked
// on the Phase 5 path before exercising three-chord progressions.
function seededPrerequisiteAttempts(): Attempt[] {
  const attempts: Attempt[] = [];
  for (let levelNumber = 1; levelNumber <= 4; levelNumber += 1) {
    const levelId = `harmony-major-${levelNumber}`;
    const sessionId = randomUUID();
    const seeds = questionSeeds(1000 + levelNumber, 10);
    seeds.forEach((seed, index) => {
      const q = makeQuestion(levelId, seed);
      if (q.exercise !== "harmony") {
        throw new Error(`Expected harmony question for ${levelId}`);
      }
      attempts.push({
        id: randomUUID(),
        sessionId,
        sessionKind: "level",
        exercise: "harmony",
        levelId,
        seed,
        generatorVersion: q.generatorVersion,
        key: formatKey(q.key),
        instrument: "piano",
        fullyCorrect: true,
        responseTimeMs: 1200,
        cadenceReplays: 0,
        questionReplays: 0,
        answeredAt: new Date(
          Date.UTC(2026, 11, 1, 9, levelNumber * 10 + index),
        ).toISOString(),
        timeZone: "UTC",
        items: q.answers.map((numeral, position) => ({
          position,
          asked: { numeral },
          given: numeral,
          correct: true,
        })),
      });
    });
  }
  return attempts;
}

test("a guest finishes a harmony level 5 session, and the attempts are kept", async ({
  page,
}) => {
  const prerequisites = seededPrerequisiteAttempts();
  await page.goto("/");
  await expect(page.getByText("Test build")).toBeVisible();

  await page.evaluate(
    ({ key, progress }) => {
      localStorage.setItem(key, JSON.stringify(progress));
    },
    {
      key: GUEST_PROGRESS_KEY,
      progress: {
        schemaVersion: GUEST_SCHEMA_VERSION,
        dailyGoal: 1,
        attempts: prerequisites,
        pendingUploads: [],
        declinedImportIds: [],
      },
    },
  );
  await page.reload();

  await page.getByRole("link", { name: "See path" }).click();
  await expect(page).toHaveURL("/practice");
  await page
    .getByRole("region", { name: "Chords and progressions" })
    .getByRole("link", { name: /^Level 5 / })
    .click();
  await expect(page).toHaveURL(`/practice/${LEVEL.id}`);
  await expect(
    page.getByRole("heading", { name: "Chords 5: Three-chord progressions" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Start", exact: true }).click();

  // Level 5 uses only I, IV and V, and replays the progression (not phrase).
  await expect(
    page.getByRole("button", { name: "Replay progression", exact: true }),
  ).toBeVisible();
  for (const absent of ["ii", "iii", "vi"]) {
    await expect(
      page.getByRole("button", {
        name: answerButtonLabel(absent),
        exact: true,
      }),
    ).toHaveCount(0);
  }

  for (const [index, answers] of GIVEN.entries()) {
    await expect(
      page.getByRole("heading", { name: `Question ${index + 1} of 10` }),
    ).toBeVisible();
    for (const answer of answers) {
      // Waits for the chord buttons to switch on after the first hearing.
      await page
        .getByRole("button", { name: answerButtonLabel(answer), exact: true })
        .click();
    }
    await expect(
      page.getByText(WRONG.has(index) ? "2 of 3 right" : "All right!"),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Play correct", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Play my answer", exact: true }),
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
  const tile = (label: string) =>
    page.locator("dl > div").filter({ hasText: label });
  await expect(tile("Questions fully right")).toContainText("8 of 10");
  await expect(tile("Chords right")).toContainText("93%");
  await expect(tile("Chords right")).toContainText("28 of 30");
  const mixUps = expectedMixUps();
  expect([...mixUps.values()].reduce((sum, n) => sum + n, 0)).toBe(2);
  for (const [line, count] of mixUps) {
    await expect(
      page.getByRole("listitem").filter({ hasText: line }),
    ).toContainText(count === 1 ? "once" : `${count} times`);
  }

  // A reload ends the session; the version 2 harmony attempts stay in the browser.
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Start", exact: true }),
  ).toBeVisible();
  const stored = await page.evaluate(
    (key) => localStorage.getItem(key),
    GUEST_PROGRESS_KEY,
  );
  const progress = guestProgressSchema.parse(JSON.parse(stored ?? "null"));
  expect(progress.schemaVersion).toBe(GUEST_SCHEMA_VERSION);
  const level5Attempts = progress.attempts.filter(
    (attempt) => attempt.levelId === LEVEL.id,
  );
  const sessionIds = new Set(
    level5Attempts.map((attempt) => attempt.sessionId),
  );
  expect(sessionIds.size).toBe(1);
  expect(level5Attempts[0]?.sessionId).not.toBeNull();
  expect(
    level5Attempts.map((attempt) => ({
      exercise: attempt.exercise,
      levelId: attempt.levelId,
      seed: attempt.seed,
      generatorVersion: attempt.generatorVersion,
      key: attempt.key,
      instrument: attempt.instrument,
      fullyCorrect: attempt.fullyCorrect,
      asked:
        attempt.exercise === "harmony"
          ? attempt.items.map((item) => item.asked.numeral)
          : attempt.items.map((item) => item.asked.degree),
      given: attempt.items.map((item) => item.given),
      replays: attempt.cadenceReplays + attempt.questionReplays,
    })),
  ).toEqual(
    QUESTIONS.map((question, index) => ({
      exercise: "harmony",
      levelId: LEVEL.id,
      seed: question.seed,
      generatorVersion: question.generatorVersion,
      key: formatKey(question.key),
      instrument: "piano",
      fullyCorrect: !WRONG.has(index),
      asked: question.answers,
      given: GIVEN[index],
      replays: 0,
    })),
  );
});
