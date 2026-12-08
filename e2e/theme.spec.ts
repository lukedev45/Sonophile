import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { answerButtonLabel } from "@/app/practice/format-answer";
import { TEST_SESSION_SEED } from "@/app/test-mode";
import { THEME_STORAGE_KEY } from "@/app/theme";
import { levelById, makeQuestion, questionSeeds } from "@/exercises";
import {
  type Attempt,
  GUEST_PROGRESS_KEY,
  GUEST_SCHEMA_VERSION,
} from "@/progress";
import { formatKey } from "@/theory";

const WCAG_TAGS = [
  "wcag2a",
  "wcag2aa",
  "wcag21a",
  "wcag21aa",
  "wcag22aa",
] as const;

const DARK_CANVAS_RGB = "rgb(19, 23, 34)";
const DARK_INK_RGB = "rgb(252, 249, 240)";
const LIGHT_CANVAS_RGB = "rgb(252, 249, 240)";
const LIGHT_INK_RGB = "rgb(28, 34, 50)";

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

function bodyColours(page: Page) {
  return page.evaluate(() => {
    const style = window.getComputedStyle(document.body);
    return {
      background: style.backgroundColor,
      color: style.color,
    };
  });
}

function samplePopulatedAttempts(): Attempt[] {
  const attempts: Attempt[] = [];
  const dayMs = 86_400_000;
  const now = Date.now();
  // Seed three recent weeks covering all three accuracy legend tiers (>=85%, 60-84%, <60%).
  const sessions = [
    { daysAgo: 1, wrongCount: 1, baseSeed: 4100 },
    { daysAgo: 8, wrongCount: 3, baseSeed: 4200 },
    { daysAgo: 15, wrongCount: 6, baseSeed: 4300 },
  ];

  for (const session of sessions) {
    const sessionId = randomUUID();
    const seeds = questionSeeds(session.baseSeed, 10);
    const sessionStartMs = now - session.daysAgo * dayMs;
    seeds.forEach((seed, index) => {
      const question = makeQuestion("melody-major-1", seed);
      if (question.exercise !== "melody") return;
      const asked = question.answers[0] ?? "1";
      const wrong = index < session.wrongCount;
      const given = wrong ? (asked === "1" ? "3" : "1") : asked;
      attempts.push({
        id: randomUUID(),
        sessionId,
        sessionKind: "level",
        exercise: "melody",
        levelId: "melody-major-1",
        seed,
        generatorVersion: question.generatorVersion,
        key: formatKey(question.key),
        instrument: "piano",
        fullyCorrect: !wrong,
        responseTimeMs: 900,
        cadenceReplays: 0,
        questionReplays: 0,
        answeredAt: new Date(sessionStartMs + index * 60_000).toISOString(),
        timeZone: "UTC",
        items: [
          {
            position: 0,
            asked: {
              degree: asked,
              scalePosition: question.items[0]?.position ?? 0,
            },
            given,
            correct: !wrong,
          },
        ],
      });
    });
  }
  return attempts;
}

test("follows OS dark preference by default and switches cleanly between System, Light and Dark", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");

  const themeGroup = page.getByRole("group", { name: "Theme" });
  const systemBtn = themeGroup.getByRole("button", {
    name: "System",
    exact: true,
  });
  const lightBtn = themeGroup.getByRole("button", {
    name: "Light",
    exact: true,
  });
  const darkBtn = themeGroup.getByRole("button", { name: "Dark", exact: true });

  await expect(systemBtn).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", /.+/);
  expect(await bodyColours(page)).toEqual({
    background: DARK_CANVAS_RGB,
    color: DARK_INK_RGB,
  });

  // Override OS dark with explicit Light and verify persistence across reload.
  await lightBtn.click();
  await expect(lightBtn).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  expect(await bodyColours(page)).toEqual({
    background: LIGHT_CANVAS_RGB,
    color: LIGHT_INK_RGB,
  });
  expect(
    await page.evaluate(
      (key) => window.localStorage.getItem(key),
      THEME_STORAGE_KEY,
    ),
  ).toBe("light");

  await page.reload();
  await expect(lightBtn).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  expect(await bodyColours(page)).toEqual({
    background: LIGHT_CANVAS_RGB,
    color: LIGHT_INK_RGB,
  });

  // Switch to explicit Dark under light OS and verify persistence across reload.
  await page.emulateMedia({ colorScheme: "light" });
  await darkBtn.click();
  await expect(darkBtn).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(await bodyColours(page)).toEqual({
    background: DARK_CANVAS_RGB,
    color: DARK_INK_RGB,
  });

  await page.reload();
  await expect(darkBtn).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(await bodyColours(page)).toEqual({
    background: DARK_CANVAS_RGB,
    color: DARK_INK_RGB,
  });

  // Return to System: removes stored override and follows light OS again.
  await systemBtn.click();
  await expect(systemBtn).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", /.+/);
  expect(
    await page.evaluate(
      (key) => window.localStorage.getItem(key),
      THEME_STORAGE_KEY,
    ),
  ).toBeNull();
  expect(await bodyColours(page)).toEqual({
    background: LIGHT_CANVAS_RGB,
    color: LIGHT_INK_RGB,
  });
});

test("dark mode navigation, stats, sign-in, privacy and lab pages pass WCAG 2.2 AA axe checks", async ({
  page,
}) => {
  const populated = samplePopulatedAttempts();
  await page.addInitScript(
    ({ themeKey, progressKey, schemaVersion, attempts }) => {
      window.localStorage.setItem(themeKey, "dark");
      window.localStorage.setItem(
        progressKey,
        JSON.stringify({
          schemaVersion,
          dailyGoal: 1,
          attempts,
          pendingUploads: [],
          declinedImportIds: [],
        }),
      );
    },
    {
      themeKey: THEME_STORAGE_KEY,
      progressKey: GUEST_PROGRESS_KEY,
      schemaVersion: GUEST_SCHEMA_VERSION,
      attempts: populated,
    },
  );

  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expectNoSeriousA11yViolations(page, "/ (dark, returning visitor)");

  await page.goto("/practice");
  await expect(
    page.getByRole("region", { name: "Melody: major" }),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(page, "/practice (dark)");

  await page.goto("/stats");
  await expect(page.getByTestId("weekly-accuracy-strip")).toBeVisible();
  await expectNoSeriousA11yViolations(page, "/stats (dark, populated)");

  await page.goto("/sign-in");
  await expectNoSeriousA11yViolations(page, "/sign-in (dark)");

  await page.goto("/privacy");
  await expectNoSeriousA11yViolations(page, "/privacy (dark)");

  await page.goto("/lab");
  await expectNoSeriousA11yViolations(page, "/lab (dark)");
});

test("dark mode exercise start, question and right/wrong feedback pass WCAG 2.2 AA axe checks", async ({
  page,
}) => {
  await page.addInitScript((themeKey) => {
    window.localStorage.setItem(themeKey, "dark");
  }, THEME_STORAGE_KEY);

  const level = levelById("melody-major-1");
  const questions = questionSeeds(TEST_SESSION_SEED, level.sessionLength).map(
    (seed) => makeQuestion(level.id, seed),
  );
  await page.goto(`/practice/${level.id}`);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expectNoSeriousA11yViolations(
    page,
    "/practice/melody-major-1 Start (dark)",
  );

  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Question 1 of 10" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Answer 1", exact: true }),
  ).toBeEnabled();
  await expectNoSeriousA11yViolations(
    page,
    "/practice/melody-major-1 Question (dark)",
  );

  // Answer question 1 wrong to verify dark danger-feedback contrast, then question 2 right for dark success contrast.
  const q1Answer = questions[0]?.answers[0] ?? "1";
  const q1Wrong = q1Answer === "1" ? "3" : "1";
  await page
    .getByRole("button", { name: answerButtonLabel(q1Wrong), exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Next question" }),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(
    page,
    "/practice/melody-major-1 Feedback wrong (dark)",
  );

  await page.getByRole("button", { name: "Next question" }).click();
  const q2Answer = questions[1]?.answers[0] ?? "1";
  await page
    .getByRole("button", { name: answerButtonLabel(q2Answer), exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Next question" }),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(
    page,
    "/practice/melody-major-1 Feedback right (dark)",
  );
});
