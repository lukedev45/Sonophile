import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { answerButtonLabel } from "@/app/practice/format-answer";
import { TEST_SESSION_SEED } from "@/app/test-mode";
import { levelById, makeQuestion, questionSeeds } from "@/exercises";
import {
  type Attempt,
  GUEST_PROGRESS_KEY,
  GUEST_SCHEMA_VERSION,
} from "@/progress";
import { formatKey } from "@/theory";
import {
  cleanupE2EUser,
  closeE2EDb,
  createE2EUserAndSession,
} from "./auth-helper";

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

function seededHistoryAttempts(count: number): Attempt[] {
  const attempts: Attempt[] = [];
  const sessions = Math.ceil(count / 10);
  for (let s = 0; s < sessions; s += 1) {
    const sessionId = randomUUID();
    const seeds = questionSeeds(3000 + s * 100, 10);
    seeds.forEach((seed, index) => {
      if (attempts.length >= count) return;
      const question = makeQuestion("melody-major-1", seed);
      if (question.exercise !== "melody") return;
      const asked = question.answers[0] ?? "1";
      const wrong = index === 2;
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
        responseTimeMs: 1000,
        cadenceReplays: 0,
        questionReplays: 0,
        answeredAt: new Date(
          Date.UTC(2026, 11, 1 + s, 12, index),
        ).toISOString(),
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

test.afterAll(async () => {
  await closeE2EDb();
});

test("static and navigation pages pass WCAG 2.2 AA axe checks", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Sonophile" })).toBeVisible();
  await expectNoSeriousA11yViolations(page, "/ (new visitor)");

  await page.goto("/practice");
  await expect(
    page.getByRole("region", { name: "Melody: major" }),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(page, "/practice (guest)");

  await page.goto("/stats");
  await expectNoSeriousA11yViolations(page, "/stats (empty)");

  await page.goto("/sign-in");
  await expectNoSeriousA11yViolations(page, "/sign-in");

  await page.goto("/privacy");
  await expectNoSeriousA11yViolations(page, "/privacy");

  await page.goto("/lab");
  await expectNoSeriousA11yViolations(page, "/lab");
});

test("exercise screens (locked, start, question, feedback, summary, harmony) pass WCAG 2.2 AA axe checks", async ({
  page,
}) => {
  await page.goto("/practice/melody-major-2");
  await expect(page.getByText("This level is locked")).toBeVisible();
  await expectNoSeriousA11yViolations(
    page,
    "/practice/melody-major-2 (locked)",
  );

  const level = levelById("melody-major-1");
  const questions = questionSeeds(TEST_SESSION_SEED, level.sessionLength).map(
    (seed) => makeQuestion(level.id, seed),
  );

  await page.goto(`/practice/${level.id}`);
  await expect(
    page.getByRole("button", { name: "Start", exact: true }),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(page, "/practice/melody-major-1 (start)");

  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Question 1 of 10" }),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(
    page,
    "/practice/melody-major-1 (question)",
  );

  for (const [index, question] of questions.entries()) {
    await expect(
      page.getByRole("heading", { name: `Question ${index + 1} of 10` }),
    ).toBeVisible();
    for (const answer of question.answers) {
      await page
        .getByRole("button", { name: answerButtonLabel(answer), exact: true })
        .click();
    }
    if (index === 0) {
      await expect(page.getByText("All right!")).toBeVisible();
      await expectNoSeriousA11yViolations(
        page,
        "/practice/melody-major-1 (feedback)",
      );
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
  await expectNoSeriousA11yViolations(
    page,
    "/practice/melody-major-1 (summary)",
  );

  await page.goto("/practice/harmony-major-1");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Question 1 of 10" }),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(
    page,
    "/practice/harmony-major-1 (question)",
  );
});

test("returning visitor, review and populated stats screens pass WCAG 2.2 AA axe checks", async ({
  page,
}) => {
  await page.goto("/practice/review/melody-major");
  await expect(page.getByTestId("review-locked")).toBeVisible();
  await expectNoSeriousA11yViolations(
    page,
    "/practice/review/melody-major (locked)",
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
        attempts: seededHistoryAttempts(50),
        pendingUploads: [],
        declinedImportIds: [],
      },
    },
  );

  await page.goto("/");
  await expect(
    page.getByRole("region", { name: "Continue practising" }),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(page, "/ (returning visitor)");

  await page.goto("/practice");
  await expect(
    page.getByRole("link", { name: "Review weak spots (Melody: major)" }),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(page, "/practice (review unlocked)");

  await page.goto("/practice/review/melody-major");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Question 1 of 10" }),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(
    page,
    "/practice/review/melody-major (question)",
  );

  await page.goto("/stats");
  await expect(page.getByTestId("weekly-accuracy-strip")).toBeVisible();
  await expectNoSeriousA11yViolations(page, "/stats (populated)");
});

test("signed-in account and practice pages pass WCAG 2.2 AA axe checks", async ({
  browser,
}) => {
  const user = await createE2EUserAndSession("A11y User", "a11y-e2e");
  const context = await browser.newContext();

  try {
    await context.addCookies([user.cookie]);
    const page = await context.newPage();

    await page.goto("/practice");
    await expect(
      page.getByRole("region", { name: "Melody: major" }),
    ).toBeVisible();
    await expectNoSeriousA11yViolations(page, "/practice (signed in)");

    await page.goto("/account");
    await expect(page.getByText(user.email)).toBeVisible();
    await expectNoSeriousA11yViolations(page, "/account");
  } finally {
    await context.close();
    await cleanupE2EUser(user.userId);
  }
});
