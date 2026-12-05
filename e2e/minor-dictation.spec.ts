import { expect, test } from "@playwright/test";
import { answerButtonLabel, formatAnswer } from "@/app/practice/format-answer";
import { TEST_SESSION_SEED } from "@/app/test-mode";
import { levelById, makeQuestion, questionSeeds } from "@/exercises";
import {
  GUEST_PROGRESS_KEY,
  GUEST_SCHEMA_VERSION,
  guestProgressSchema,
} from "@/progress";
import { formatKey } from "@/theory";

// A guest finishes a minor-key dictation session at level 1, then reloads to
// check what the browser kept. Flat degrees show with ♭ on screen (buttons,
// feedback, mix-ups) while localStorage keeps canonical ASCII ("b3").

const LEVEL = levelById("melody-minor-1");
const QUESTIONS = questionSeeds(TEST_SESSION_SEED, LEVEL.sessionLength).map(
  (seed) => makeQuestion(LEVEL.id, seed),
);

// Questions 3 and 7 are answered wrong on purpose: b3 is answered 1, and any
// other degree is answered b3 so ♭3 is exercised on screen and "b3" in storage.
const WRONG = new Set([2, 6]);
const GIVEN = QUESTIONS.map((question, index) =>
  question.answers.map((answer) =>
    WRONG.has(index) ? (answer === "b3" ? "1" : "b3") : answer,
  ),
);

// The mix-ups the summary should list, formatted as displayed on screen.
function expectedMixUps(): Map<string, number> {
  const counts = new Map<string, number>();
  QUESTIONS.forEach((question, index) => {
    question.answers.forEach((asked, item) => {
      const given = GIVEN[index]?.[item];
      if (given === undefined || given === asked) return;
      const line = `Asked ${formatAnswer(asked)}, answered ${formatAnswer(given)}`;
      counts.set(line, (counts.get(line) ?? 0) + 1);
    });
  });
  return counts;
}

test("a guest finishes a minor dictation level 1 session, and the attempts are kept", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByText("Test build")).toBeVisible();

  await page.getByRole("link", { name: "Start practising" }).click();
  await expect(page).toHaveURL("/practice");
  await page
    .getByRole("region", { name: "Melody: minor" })
    .getByRole("link", { name: /^Level 1 / })
    .click();
  await expect(page).toHaveURL(`/practice/${LEVEL.id}`);
  await expect(
    page.getByRole("heading", { name: "Minor melody 1: Home notes: 1, ♭3, 5" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Start", exact: true }).click();

  for (const [index, answers] of GIVEN.entries()) {
    await expect(
      page.getByRole("heading", { name: `Question ${index + 1} of 10` }),
    ).toBeVisible();
    for (const answer of answers) {
      // Buttons show ♭3, ♭6, ♭7 while stored answers stay ASCII (b3, b6, b7).
      await page
        .getByRole("button", { name: answerButtonLabel(answer), exact: true })
        .click();
    }
    await expect(
      page.getByText(WRONG.has(index) ? "0 of 1 right" : "All right!"),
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
  await expect(tile("Notes right")).toContainText("80%");
  await expect(tile("Notes right")).toContainText("8 of 10");
  const mixUps = expectedMixUps();
  expect([...mixUps.values()].reduce((sum, n) => sum + n, 0)).toBe(2);
  for (const [line, count] of mixUps) {
    await expect(
      page.getByRole("listitem").filter({ hasText: line }),
    ).toContainText(count === 1 ? "once" : `${count} times`);
  }

  // A reload ends the session; the version 2 attempts stay in the browser.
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
  const sessionIds = new Set(
    progress.attempts.map((attempt) => attempt.sessionId),
  );
  expect(sessionIds.size).toBe(1);
  expect(progress.attempts[0]?.sessionId).not.toBeNull();
  expect(
    progress.attempts.some(
      (attempt) =>
        attempt.exercise === "melody" &&
        attempt.items.some(
          (item) => item.given === "b3" || item.asked.degree === "b3",
        ),
    ),
  ).toBe(true);
  expect(
    progress.attempts.map((attempt) => ({
      exercise: attempt.exercise,
      levelId: attempt.levelId,
      seed: attempt.seed,
      generatorVersion: attempt.generatorVersion,
      key: attempt.key,
      instrument: attempt.instrument,
      fullyCorrect: attempt.fullyCorrect,
      asked:
        attempt.exercise === "melody"
          ? attempt.items.map((item) => item.asked.degree)
          : attempt.items.map((item) => item.asked.numeral),
      given: attempt.items.map((item) => item.given),
      replays: attempt.cadenceReplays + attempt.questionReplays,
    })),
  ).toEqual(
    QUESTIONS.map((question, index) => ({
      exercise: "melody",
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
