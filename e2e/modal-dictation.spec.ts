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

type ModalCase = Readonly<{
  levelId: string;
  regionName: string;
  heading: string;
  /** Characteristic altered degree in this mode, exercised as a deliberate wrong answer. */
  characteristicDegree: string;
}>;

const MODAL_CASES: readonly ModalCase[] = [
  {
    levelId: "melody-dorian-1",
    regionName: "Melody: dorian",
    heading: "Dorian melody 1: All seven",
    characteristicDegree: "b3",
  },
  {
    levelId: "melody-mixolydian-1",
    regionName: "Melody: mixolydian",
    heading: "Mixolydian melody 1: All seven",
    characteristicDegree: "b7",
  },
  {
    levelId: "melody-lydian-1",
    regionName: "Melody: lydian",
    heading: "Lydian melody 1: All seven",
    characteristicDegree: "#4",
  },
  {
    levelId: "melody-phrygian-1",
    regionName: "Melody: phrygian",
    heading: "Phrygian melody 1: All seven",
    characteristicDegree: "b2",
  },
];

// Questions 3 and 7 are answered wrong on purpose so both right and wrong
// paths, mix-ups and canonical ASCII storage for altered degrees are verified.
const WRONG_INDICES = new Set([2, 6]);

for (const modalCase of MODAL_CASES) {
  test(`a guest finishes a full ${modalCase.levelId} session, and the attempts are kept`, async ({
    page,
  }) => {
    const level = levelById(modalCase.levelId);
    const questions = questionSeeds(TEST_SESSION_SEED, level.sessionLength).map(
      (seed) => makeQuestion(level.id, seed),
    );
    const given = questions.map((question, index) =>
      question.answers.map((answer) =>
        WRONG_INDICES.has(index)
          ? answer === modalCase.characteristicDegree
            ? "1"
            : modalCase.characteristicDegree
          : answer,
      ),
    );

    const expectedMixUps = new Map<string, number>();
    questions.forEach((question, index) => {
      question.answers.forEach((asked, itemIndex) => {
        const answered = given[index]?.[itemIndex];
        if (answered === undefined || answered === asked) return;
        const line = `Asked ${formatAnswer(asked)}, answered ${formatAnswer(answered)}`;
        expectedMixUps.set(line, (expectedMixUps.get(line) ?? 0) + 1);
      });
    });

    await page.goto("/practice");
    await expect(page.getByText("Test build")).toBeVisible();

    await page
      .getByRole("region", { name: modalCase.regionName })
      .getByRole("link", { name: /^Level 1 / })
      .click();
    await expect(page).toHaveURL(`/practice/${level.id}`);
    await expect(
      page.getByRole("heading", { name: modalCase.heading }),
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
        page.getByText(
          WRONG_INDICES.has(index) ? "0 of 1 right" : "All right!",
        ),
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

    for (const [line, count] of expectedMixUps) {
      await expect(
        page.getByRole("listitem").filter({ hasText: line }),
      ).toContainText(count === 1 ? "once" : `${count} times`);
    }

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

    expect(
      progress.attempts.some(
        (attempt) =>
          attempt.exercise === "melody" &&
          attempt.items.some(
            (item) =>
              item.given === modalCase.characteristicDegree ||
              item.asked.degree === modalCase.characteristicDegree,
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
      })),
    ).toEqual(
      questions.map((question, index) => ({
        exercise: "melody",
        levelId: level.id,
        seed: question.seed,
        generatorVersion: question.generatorVersion,
        key: formatKey(question.key),
        instrument: "piano",
        fullyCorrect: !WRONG_INDICES.has(index),
        asked: question.answers,
        given: given[index],
      })),
    );
  });
}
