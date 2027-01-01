import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { INSTRUMENT_STORAGE_KEY } from "@/app/instrument-preference";
import { answerButtonLabel } from "@/app/practice/format-answer";
import { TEST_SESSION_SEED } from "@/app/test-mode";
import { THEME_STORAGE_KEY } from "@/app/theme";
import { levelById, makeQuestion, questionSeeds } from "@/exercises";
import { GUEST_PROGRESS_KEY, guestProgressSchema } from "@/progress";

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

test("switches to electric piano, persists across reloads, and records attempts with instrument id", async ({
  page,
}) => {
  const level = levelById("melody-major-1");
  const questions = questionSeeds(TEST_SESSION_SEED, level.sessionLength).map(
    (seed) => makeQuestion(level.id, seed),
  );

  await page.goto(`/practice/${level.id}`);

  const picker = page.getByRole("group", { name: "Instrument" });
  const pianoBtn = picker.getByRole("button", { name: "Piano", exact: true });
  const epBtn = picker.getByRole("button", {
    name: "Electric piano",
    exact: true,
  });

  await expect(pianoBtn).toHaveAttribute("aria-pressed", "true");
  await expect(epBtn).toHaveAttribute("aria-pressed", "false");

  await epBtn.click();
  await expect(epBtn).toHaveAttribute("aria-pressed", "true");
  await expect(pianoBtn).toHaveAttribute("aria-pressed", "false");

  expect(
    await page.evaluate(
      (key) => window.localStorage.getItem(key),
      INSTRUMENT_STORAGE_KEY,
    ),
  ).toBe("electric-piano");

  await page.reload();
  await expect(epBtn).toHaveAttribute("aria-pressed", "true");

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
    (key) => window.localStorage.getItem(key),
    GUEST_PROGRESS_KEY,
  );
  const progress = guestProgressSchema.parse(JSON.parse(stored ?? "null"));
  expect(progress.attempts).toHaveLength(10);
  for (const attempt of progress.attempts) {
    expect(attempt.instrument).toBe("electric-piano");
  }
});

test("supports switching instruments mid-session and passes WCAG 2.2 AA checks in light and dark themes", async ({
  page,
}) => {
  await page.addInitScript((instrumentKey) => {
    window.localStorage.setItem(instrumentKey, "electric-piano");
  }, INSTRUMENT_STORAGE_KEY);

  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/practice/harmony-major-1");
  await expectNoSeriousA11yViolations(
    page,
    "/practice/harmony-major-1 start (light, electric piano)",
  );

  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Question 1 of 10" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Answer I", exact: true }),
  ).toBeEnabled();

  const picker = page.getByRole("group", { name: "Instrument" });
  await picker.getByRole("button", { name: "Piano", exact: true }).click();
  await expect(
    picker.getByRole("button", { name: "Piano", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("button", { name: "Answer I", exact: true }),
  ).toBeEnabled();

  await page.evaluate((themeKey) => {
    window.localStorage.setItem(themeKey, "dark");
    document.documentElement.dataset.theme = "dark";
  }, THEME_STORAGE_KEY);
  await expectNoSeriousA11yViolations(
    page,
    "/practice/harmony-major-1 question (dark, instrument picker)",
  );
});

test("serves electric-piano samples with audio/mpeg and immutable cache headers", async ({
  request,
}) => {
  const response = await request.get("/samples/electric-piano/v1/D4.mp3");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("audio/mpeg");
  expect(response.headers()["cache-control"]).toContain("immutable");
  expect(response.headers()["cache-control"]).toContain("max-age=31536000");
});
