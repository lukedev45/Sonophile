import { expect, type Page, test } from "@playwright/test";
import { answerButtonLabel } from "@/app/practice/format-answer";
import { TEST_SESSION_SEED } from "@/app/test-mode";
import { levelById, makeQuestion, questionSeeds } from "@/exercises";
import { meSummaryResponseSchema } from "@/progress";
import {
  cleanupE2EUser,
  closeE2EDb,
  createE2EUserAndSession,
} from "./auth-helper";

// End-to-end coverage of Phase 5 (the Duolingo layer):
// 1. Passing level 1 unlocks level 2, updates the path, landing Continue card and /stats.
// 2. Streaks advance across day boundaries and reset after a missed day using
//    Playwright's built-in clock control (no test hooks in app code).
// 3. A signed-in user sees the exact same XP and streak in the header as
//    GET /api/me/summary returns from server-checked attempts.

const LEVEL_1 = levelById("melody-major-1");
const QUESTIONS = questionSeeds(TEST_SESSION_SEED, LEVEL_1.sessionLength).map(
  (seed) => makeQuestion(LEVEL_1.id, seed),
);

// Questions 3 and 7 answered wrong on purpose -> 8 of 10 right (80%, passing).
const WRONG = new Set([2, 6]);
const PASSING_GIVEN = QUESTIONS.map((question, index) =>
  question.answers.map((answer) =>
    WRONG.has(index) ? (answer === "1" ? "2" : "1") : answer,
  ),
);

async function finishOpenLevel1Session(page: Page): Promise<void> {
  for (const [index, answers] of PASSING_GIVEN.entries()) {
    await expect(
      page.getByRole("heading", { name: `Question ${index + 1} of 10` }),
    ).toBeVisible();
    for (const answer of answers) {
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
}

async function playLevel1FromUrl(page: Page): Promise<void> {
  await page.goto(`/practice/${LEVEL_1.id}`);
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await finishOpenLevel1Session(page);
}

test.afterAll(async () => {
  await closeE2EDb();
});

test("guest passes level 1, unlocks level 2, sees Continue card and /stats", async ({
  page,
}) => {
  await page.goto("/practice");

  // Brand-new visitor sees 0 days / 0 XP right away and Level 2 locked.
  await expect(page.getByTestId("header-streak")).toHaveText("0 days");
  await expect(page.getByTestId("header-xp")).toHaveText("0 XP");

  const majorSection = page.getByRole("region", { name: "Melody: major" });
  await expect(
    majorSection.getByRole("link", { name: /^Level 1 / }),
  ).toContainText("Up next");
  await expect(
    majorSection.getByRole("link", { name: /^Level 2 / }),
  ).toContainText("Locked");

  // Direct navigation to a locked level names Level 1 and links directly to it.
  await page.goto("/practice/melody-major-2");
  await expect(page.getByText("This level is locked")).toBeVisible();
  await page
    .getByRole("link", {
      name: "Pass Major melody 1: Home notes: 1, 3, 5 first",
    })
    .click();
  await expect(page).toHaveURL("/practice/melody-major-1");

  // Finish a passing 80% session on Level 1 (8 items + 5 session + 10 first pass = 23 XP).
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await finishOpenLevel1Session(page);

  await expect(page.getByTestId("session-xp-total")).toHaveText("+23 XP");
  await expect(page.getByTestId("session-daily-goal")).toContainText(
    "1 of 1 session today",
  );
  await expect(page.getByTestId("session-streak-message")).toHaveText(
    "Streak: 1 day",
  );
  await expect(page.getByRole("link", { name: "Next level" })).toHaveAttribute(
    "href",
    "/practice/melody-major-2",
  );

  // Returning to /practice shows Level 1 Passed, Level 2 Open/Up next, and opens Level 2.
  await page.goto("/practice");
  await expect(page.getByTestId("header-streak")).toHaveText("1 day");
  await expect(page.getByTestId("header-xp")).toHaveText("23 XP");
  await expect(
    majorSection.getByRole("link", { name: /^Level 1 / }),
  ).toContainText("Passed");
  await expect(
    majorSection.getByRole("link", { name: /^Level 2 / }),
  ).toContainText("Up next");

  await majorSection.getByRole("link", { name: /^Level 2 / }).click();
  await expect(page).toHaveURL("/practice/melody-major-2");
  await expect(
    page.getByRole("button", { name: "Start", exact: true }),
  ).toBeVisible();

  // Landing page now shows the returning-visitor Continue card pointing to Level 2.
  await page.goto("/");
  const continueCard = page.getByRole("region", {
    name: "Continue practising",
  });
  await expect(continueCard).toContainText("Major melody 2: First five");
  await expect(
    continueCard.getByRole("link", { name: "Continue", exact: true }),
  ).toHaveAttribute("href", "/practice/melody-major-2");

  // /stats reflects the 80% accuracy, 23 XP and 8-week plain HTML/CSS strip.
  await page.goto("/stats");
  await expect(
    page.getByTestId("weekly-accuracy-strip").locator("li"),
  ).toHaveCount(8);
  await expect(
    page.getByRole("region", { name: "Melody: major" }),
  ).toContainText("80%");
});

test("guest streak increments across consecutive days and resets after a missed day", async ({
  browser,
}) => {
  const context = await browser.newContext({ timezoneId: "UTC" });
  const page = await context.newPage();

  try {
    // Day 1 (2026-12-01 UTC): first session starts a 1-day streak.
    await page.clock.install({ time: new Date("2026-12-01T12:00:00.000Z") });
    await playLevel1FromUrl(page);

    await expect(page.getByTestId("session-xp-total")).toHaveText("+23 XP");
    await expect(page.getByTestId("session-streak-message")).toHaveText(
      "Streak: 1 day",
    );
    await expect(page.getByTestId("header-streak")).toHaveText("1 day");
    await expect(page.getByTestId("header-xp")).toHaveText("23 XP");

    // Second session on Day 1: once-per-day streak message does not repeat; no second first-pass XP.
    await page.getByRole("button", { name: "Again", exact: true }).click();
    await finishOpenLevel1Session(page);
    await expect(page.getByTestId("session-xp-total")).toHaveText("+13 XP");
    await expect(page.getByTestId("session-streak-message")).toHaveCount(0);
    await expect(page.getByTestId("header-streak")).toHaveText("1 day");
    await expect(page.getByTestId("header-xp")).toHaveText("36 XP");

    // Day 2 (2026-12-02 UTC): yesterday's streak still counts before playing, then becomes 2 days.
    await page.clock.setSystemTime(new Date("2026-12-02T12:00:00.000Z"));
    await page.goto("/practice");
    expect(
      await page.evaluate(() => new Date().toISOString().slice(0, 10)),
    ).toBe("2026-12-02");
    await expect(page.getByTestId("header-streak")).toHaveText("1 day");

    await playLevel1FromUrl(page);
    await expect(page.getByTestId("session-streak-message")).toHaveText(
      "Streak: 2 days",
    );
    await expect(page.getByTestId("header-streak")).toHaveText("2 days");
    await expect(page.getByTestId("header-xp")).toHaveText("49 XP");

    // Day 4 (2026-12-04 UTC, missed Day 3): streak drops to 0 until finishing a session, then 1.
    await page.clock.setSystemTime(new Date("2026-12-04T12:00:00.000Z"));
    await page.goto("/practice");
    expect(
      await page.evaluate(() => new Date().toISOString().slice(0, 10)),
    ).toBe("2026-12-04");
    await expect(page.getByTestId("header-streak")).toHaveText("0 days");

    await playLevel1FromUrl(page);
    await expect(page.getByTestId("session-streak-message")).toHaveText(
      "Streak: 1 day",
    );
    await expect(page.getByTestId("header-streak")).toHaveText("1 day");
    await expect(page.getByTestId("header-xp")).toHaveText("62 XP");
  } finally {
    await context.close();
  }
});

test("signed-in user sees the same XP and streak in the header as GET /api/me/summary", async ({
  browser,
}) => {
  const user = await createE2EUserAndSession("Header Parity", "phase5-parity");
  const context = await browser.newContext({ timezoneId: "UTC" });

  try {
    await context.addCookies([user.cookie]);
    const page = await context.newPage();

    await playLevel1FromUrl(page);

    // Wait for server-computed summary outcome after pending uploads flush.
    await expect(page.getByTestId("session-xp-total")).toHaveText("+23 XP");
    await expect(page.getByTestId("session-streak-message")).toHaveText(
      "Streak: 1 day",
    );

    const serverJson: unknown = await page.evaluate(async () => {
      const response = await fetch("/api/me/summary?timeZone=UTC");
      if (!response.ok) {
        throw new Error(`GET /api/me/summary failed with ${response.status}`);
      }
      return response.json();
    });
    const parsed = meSummaryResponseSchema.parse(serverJson);

    expect(parsed.summary.totalXp).toBe(23);
    expect(parsed.summary.currentStreak).toBe(1);
    expect(parsed.summary.levels["melody-major-2"]?.status).toBe("open");

    await page.goto("/practice");
    await expect(page.getByTestId("header-xp")).toHaveText(
      `${parsed.summary.totalXp} XP`,
    );
    await expect(page.getByTestId("header-streak")).toHaveText(
      parsed.summary.currentStreak === 1
        ? "1 day"
        : `${parsed.summary.currentStreak} days`,
    );
  } finally {
    await context.close();
    await cleanupE2EUser(user.userId);
  }
});
