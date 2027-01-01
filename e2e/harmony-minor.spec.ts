import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { answerButtonLabel } from "@/app/practice/format-answer";
import { TEST_SESSION_SEED } from "@/app/test-mode";
import { THEME_STORAGE_KEY } from "@/app/theme";
import { KEY_POOLS, levelById, makeQuestion, questionSeeds } from "@/exercises";
import {
  type Attempt,
  GUEST_PROGRESS_KEY,
  GUEST_SCHEMA_VERSION,
  guestProgressSchema,
} from "@/progress";
import { formatKey } from "@/theory";

const WCAG_TAGS = [
  "wcag2a",
  "wcag2aa",
  "wcag21a",
  "wcag21aa",
  "wcag22aa",
] as const;

async function expectNoSeriousA11yViolations(
  page: Page,
  screenName: string,
): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags([...WCAG_TAGS])
    .analyze();
  const blocking = results.violations.filter(
    (violation) =>
      violation.impact === "serious" || violation.impact === "critical",
  );
  expect(
    blocking,
    `${screenName} had serious/critical axe violations:\n${JSON.stringify(
      blocking.map((v) => ({
        id: v.id,
        impact: v.impact,
        help: v.help,
        nodes: v.nodes.map((n) => n.target),
      })),
      null,
      2,
    )}`,
  ).toEqual([]);
}

function seededMinorHarmonyAttempts(levels: readonly number[]): Attempt[] {
  const attempts: Attempt[] = [];
  for (const levelNumber of levels) {
    const levelId = `harmony-minor-${levelNumber}`;
    const sessionId = randomUUID();
    const seeds = questionSeeds(2000 + levelNumber, 10);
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
        responseTimeMs: 1100,
        cadenceReplays: 0,
        questionReplays: 0,
        answeredAt: new Date(
          Date.UTC(2026, 11, 1, 10, levelNumber * 10 + index),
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

test("a guest finishes minor harmony level 1 from /practice with minor keys persisted", async ({
  page,
}) => {
  const level = levelById("harmony-minor-1");
  const questions = questionSeeds(TEST_SESSION_SEED, level.sessionLength).map(
    (seed) => makeQuestion(level.id, seed),
  );
  const minorKeys = new Set(KEY_POOLS.minor.map(formatKey));

  await page.goto("/practice");
  await page
    .getByRole("region", { name: "Chords: minor" })
    .getByRole("link", { name: /^Level 1 / })
    .click();
  await expect(page).toHaveURL("/practice/harmony-minor-1");
  await expect(
    page.getByRole("heading", {
      name: "Minor chords 1: Primary chords: i, iv, V",
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Start", exact: true }).click();

  for (const [index, question] of questions.entries()) {
    await expect(
      page.getByRole("heading", { name: `Question ${index + 1} of 10` }),
    ).toBeVisible();
    for (const answer of question.answers) {
      await page
        .getByRole("button", { name: answerButtonLabel(answer), exact: true })
        .click();
    }
    await page
      .getByRole("button", {
        name: index === 9 ? "See results" : "Next question",
      })
      .click();
  }

  await expect(
    page.getByRole("heading", { name: "Session complete" }),
  ).toBeVisible();
  const stored = await page.evaluate(
    (key) => localStorage.getItem(key),
    GUEST_PROGRESS_KEY,
  );
  const progress = guestProgressSchema.parse(JSON.parse(stored ?? "null"));
  expect(progress.attempts).toHaveLength(10);
  for (const attempt of progress.attempts) {
    expect(attempt.exercise).toBe("harmony");
    expect(attempt.levelId).toBe("harmony-minor-1");
    expect(minorKeys.has(attempt.key)).toBe(true);
  }
});

test("minor harmony level 4 renders flat numerals accessibly and level 5 plays three-chord progressions", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await page.evaluate(
    ({ key, progress }) => {
      localStorage.setItem(key, JSON.stringify(progress));
    },
    {
      key: GUEST_PROGRESS_KEY,
      progress: {
        schemaVersion: GUEST_SCHEMA_VERSION,
        dailyGoal: 1,
        attempts: seededMinorHarmonyAttempts([1, 2, 3, 4]),
        pendingUploads: [],
        declinedImportIds: [],
      },
    },
  );

  // Level 4: all six minor chords (i, ♭III, iv, V, ♭VI, ♭VII) in light & dark mode.
  await page.goto("/practice/harmony-minor-4");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  for (const numeral of ["i", "bIII", "iv", "V", "bVI", "bVII"]) {
    await expect(
      page.getByRole("button", {
        name: answerButtonLabel(numeral),
        exact: true,
      }),
    ).toBeEnabled();
  }
  await expectNoSeriousA11yViolations(
    page,
    "/practice/harmony-minor-4 (light)",
  );

  await page.evaluate((themeKey) => {
    window.localStorage.setItem(themeKey, "dark");
    document.documentElement.dataset.theme = "dark";
  }, THEME_STORAGE_KEY);
  await expectNoSeriousA11yViolations(page, "/practice/harmony-minor-4 (dark)");

  // Level 5: three-chord minor progressions (i, iv, V).
  const level5 = levelById("harmony-minor-5");
  const questions = questionSeeds(TEST_SESSION_SEED, level5.sessionLength).map(
    (seed) => makeQuestion(level5.id, seed),
  );
  await page.goto("/practice/harmony-minor-5");
  await expect(
    page.getByRole("heading", {
      name: "Minor chords 5: Three-chord progressions",
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Replay progression", exact: true }),
  ).toBeVisible();

  for (const [index, question] of questions.entries()) {
    await expect(
      page.getByRole("heading", { name: `Question ${index + 1} of 10` }),
    ).toBeVisible();
    for (const answer of question.answers) {
      await page
        .getByRole("button", { name: answerButtonLabel(answer), exact: true })
        .click();
    }
    await page
      .getByRole("button", {
        name: index === 9 ? "See results" : "Next question",
      })
      .click();
  }

  await expect(
    page.getByRole("heading", { name: "Session complete" }),
  ).toBeVisible();
  const stored = await page.evaluate(
    (key) => localStorage.getItem(key),
    GUEST_PROGRESS_KEY,
  );
  const progress = guestProgressSchema.parse(JSON.parse(stored ?? "null"));
  expect(
    progress.attempts.filter(
      (attempt) => attempt.levelId === "harmony-minor-5",
    ),
  ).toHaveLength(10);
});
