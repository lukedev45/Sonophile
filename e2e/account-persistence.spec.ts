import { randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import { answerButtonLabel } from "@/app/practice/format-answer";
import { TEST_SESSION_SEED } from "@/app/test-mode";
import { levelById, makeQuestion, questionSeeds } from "@/exercises";
import { GUEST_PROGRESS_KEY, guestProgressSchema } from "@/progress";
import { formatKey } from "@/theory";
import {
  addSessionForUser,
  cleanupE2EUser,
  closeE2EDb,
  countUserRows,
  createE2EUserAndSession,
  getStoredAttempt,
} from "./auth-helper";

const LEVEL = levelById("melody-major-1");
const QUESTIONS = questionSeeds(TEST_SESSION_SEED, LEVEL.sessionLength).map(
  (seed) => makeQuestion(LEVEL.id, seed),
);

// Questions 3 and 7 wrong -> 8 of 10 right (80%).
const WRONG = new Set([2, 6]);
const GIVEN = QUESTIONS.map((question, index) =>
  question.answers.map((answer) =>
    WRONG.has(index) ? (answer === "1" ? "2" : "1") : answer,
  ),
);

async function playLevel1Session(page: Page): Promise<void> {
  await page.goto(`/practice/${LEVEL.id}`);
  await page.getByRole("button", { name: "Start", exact: true }).click();

  for (const [index, answers] of GIVEN.entries()) {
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

test.afterAll(async () => {
  await closeE2EDb();
});

test("guest practises, signs in, imports progress, and sees it on a second device", async ({
  browser,
}) => {
  const user = await createE2EUserAndSession("Alex Musician", "cross-device");

  const phoneContext = await browser.newContext();
  const laptopContext = await browser.newContext();

  try {
    // 1. Phone: play a full session as a guest and see local progress on /practice.
    const phone = await phoneContext.newPage();
    await playLevel1Session(phone);

    await phone.goto("/practice");
    const phoneLevel1 = phone
      .getByRole("region", { name: "Melody: major" })
      .getByRole("link", { name: /^Level 1 / });
    await expect(phoneLevel1).toContainText(
      "10 questions · 1 session · Best 80%",
    );

    // 2. Phone: sign in (DB-seeded signed session cookie) and accept guest import.
    await phoneContext.addCookies([user.cookie]);
    await phone.goto("/practice");

    const banner = phone.getByRole("complementary", {
      name: "Import local practice",
    });
    await expect(banner).toContainText(
      "Add the 10 questions practised on this device to your account?",
    );
    await banner.getByRole("button", { name: "Yes", exact: true }).click();

    await expect(banner).toHaveCount(0);
    await expect(phoneLevel1).toContainText(
      "10 questions · 1 session · Best 80%",
    );

    // Confirmed imported attempts are removed from local browser storage.
    const storedAfterImport = await phone.evaluate(
      (key) => localStorage.getItem(key),
      GUEST_PROGRESS_KEY,
    );
    const parsedAfterImport = guestProgressSchema.parse(
      JSON.parse(storedAfterImport ?? "null"),
    );
    expect(parsedAfterImport.attempts).toHaveLength(0);

    // 3. Laptop: brand-new browser context (empty localStorage) signed in as the
    //    same user sees identical progress on /practice from PostgreSQL.
    const laptopCookie = await addSessionForUser(user.userId);
    await laptopContext.addCookies([laptopCookie]);
    const laptop = await laptopContext.newPage();
    await laptop.goto("/practice");

    const laptopLevel1 = laptop
      .getByRole("region", { name: "Melody: major" })
      .getByRole("link", { name: /^Level 1 / });
    await expect(laptopLevel1).toContainText(
      "10 questions · 1 session · Best 80%",
    );
  } finally {
    await phoneContext.close();
    await laptopContext.close();
    await cleanupE2EUser(user.userId);
  }
});

test("a forged 'correct' attempt sent through the API is stored as wrong", async ({
  browser,
}) => {
  const user = await createE2EUserAndSession("Forger Test", "forged");
  const context = await browser.newContext();

  try {
    await context.addCookies([user.cookie]);
    const page = await context.newPage();
    await page.goto("/practice");

    const question = makeQuestion("melody-major-1", 42);
    if (question.exercise !== "melody") {
      throw new Error("Expected melody question");
    }
    const askedDegree = question.answers[0] ?? "1";
    const wrongDegree = askedDegree === "1" ? "2" : "1";
    const attemptId = randomUUID();

    const apiResult = await page.evaluate(
      async ({ attempt }) => {
        const response = await fetch("/api/attempts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ source: "live", attempts: [attempt] }),
        });
        return {
          status: response.status,
          body: await response.json(),
        };
      },
      {
        attempt: {
          id: attemptId,
          sessionId: randomUUID(),
          sessionKind: "level",
          exercise: "melody",
          levelId: "melody-major-1",
          seed: 42,
          generatorVersion: question.generatorVersion,
          key: formatKey(question.key),
          instrument: "piano",
          // Forged flags claiming the wrong answer was right.
          fullyCorrect: true,
          responseTimeMs: 1200,
          cadenceReplays: 0,
          questionReplays: 0,
          answeredAt: new Date().toISOString(),
          timeZone: "UTC",
          items: [
            {
              position: 0,
              asked: {
                degree: wrongDegree,
                scalePosition: question.items[0]?.position ?? 0,
              },
              given: wrongDegree,
              correct: true,
            },
          ],
        },
      },
    );

    expect(apiResult.status).toBe(200);
    expect(apiResult.body).toEqual({
      results: [{ id: attemptId, status: "stored" }],
    });

    const stored = await getStoredAttempt(attemptId);
    expect(stored).not.toBeNull();
    expect(stored?.userId).toBe(user.userId);
    expect(stored?.fullyCorrect).toBe(false);
    expect(stored?.items).toEqual([
      {
        position: 0,
        asked: askedDegree,
        given: wrongDegree,
        correct: false,
      },
    ]);
  } finally {
    await context.close();
    await cleanupE2EUser(user.userId);
  }
});

test("deleting an account removes the user, sessions and attempts from PostgreSQL", async ({
  browser,
}) => {
  const user = await createE2EUserAndSession("Delete Me", "delete-e2e");
  const context = await browser.newContext();

  try {
    await context.addCookies([user.cookie]);
    const page = await context.newPage();

    // Seed one server-checked attempt while signed in.
    const question = makeQuestion("melody-major-1", 7);
    if (question.exercise !== "melody") {
      throw new Error("Expected melody question");
    }
    const askedDegree = question.answers[0] ?? "1";
    await page.goto("/practice");
    const uploadStatus = await page.evaluate(
      async ({ attempt }) => {
        const res = await fetch("/api/attempts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ source: "live", attempts: [attempt] }),
        });
        return res.status;
      },
      {
        attempt: {
          id: randomUUID(),
          sessionId: randomUUID(),
          sessionKind: "level",
          exercise: "melody",
          levelId: "melody-major-1",
          seed: 7,
          generatorVersion: question.generatorVersion,
          key: formatKey(question.key),
          instrument: "piano",
          fullyCorrect: true,
          responseTimeMs: 900,
          cadenceReplays: 0,
          questionReplays: 0,
          answeredAt: new Date().toISOString(),
          timeZone: "UTC",
          items: [
            {
              position: 0,
              asked: {
                degree: askedDegree,
                scalePosition: question.items[0]?.position ?? 0,
              },
              given: askedDegree,
              correct: true,
            },
          ],
        },
      },
    );
    expect(uploadStatus).toBe(200);
    expect(await countUserRows(user.userId)).toEqual({
      users: 1,
      sessions: 1,
      attempts: 1,
      items: 1,
    });

    // Visit /account, type DELETE, and delete the account.
    await page.goto("/account");
    await expect(page.getByText(user.email)).toBeVisible();
    await page.getByLabel(/Type DELETE to confirm/i).fill("DELETE");
    await page
      .getByRole("button", { name: "Delete my account", exact: true })
      .click();

    await expect(page).toHaveURL("/");
    await expect(
      page.getByRole("link", { name: "Sign in", exact: true }),
    ).toBeVisible();

    // /account now redirects signed-out visitors to /sign-in.
    await page.goto("/account");
    await expect(page).toHaveURL("/sign-in");

    // Nothing remains in PostgreSQL.
    expect(await countUserRows(user.userId)).toEqual({
      users: 0,
      sessions: 0,
      attempts: 0,
      items: 0,
    });
  } finally {
    await context.close();
    await cleanupE2EUser(user.userId);
  }
});
