import { expect, test } from "@playwright/test";
import { TEST_SESSION_SEED } from "@/app/test-mode";
import { levelById, makeQuestion, questionSeeds } from "@/exercises";

// Verifies WCAG 2.2 AA keyboard navigation, skip link, header dialog focus
// management, full keyboard-only practice session and 200% text zoom layout.

test("skip link moves focus to #main-content and daily goal dialog restores focus cleanly", async ({
  page,
}) => {
  await page.goto("/practice");

  // First Tab lands on the skip link; activating it moves focus to <main>.
  await page.keyboard.press("Tab");
  const skipLink = page.getByRole("link", { name: "Skip to main content" });
  await expect(skipLink).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main-content")).toBeFocused();

  // Opening the guest daily goal popover moves focus into the dialog;
  // Escape closes it and returns focus to the trigger button.
  const goalTrigger = page.getByRole("button", {
    name: /^Goal: 0\/1, daily goal settings$/,
  });
  await goalTrigger.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Daily goal" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "1 / day" })).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(goalTrigger).toBeFocused();

  // Selecting a new goal updates the trigger label and restores focus to it.
  await page.keyboard.press("Enter");
  await dialog.getByRole("button", { name: "2 / day" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /^Goal: 0\/2, daily goal settings$/ }),
  ).toBeFocused();
});

test("a full level 1 session can be completed by keyboard only with clean focus transitions", async ({
  page,
}) => {
  const level = levelById("melody-major-1");
  const questions = questionSeeds(TEST_SESSION_SEED, level.sessionLength).map(
    (seed) => makeQuestion(level.id, seed),
  );

  await page.goto(`/practice/${level.id}`);
  const startButton = page.getByRole("button", { name: "Start", exact: true });
  await expect(startButton).toBeFocused();
  await page.keyboard.press("Enter");

  for (const [index, question] of questions.entries()) {
    const heading = page.getByRole("heading", {
      name: `Question ${index + 1} of 10`,
    });
    await expect(heading).toBeVisible();
    await expect(heading).toBeFocused();
    // Wait until first hearing finishes and answer buttons unlock.
    await expect(
      page.getByRole("button", { name: "Answer 1", exact: true }),
    ).toBeEnabled();

    for (const answer of question.answers) {
      await page.keyboard.press(answer);
    }

    const advanceButton = page.getByRole("button", {
      name: index === 9 ? "See results" : "Next question",
    });
    await expect(advanceButton).toBeFocused();
    await page.keyboard.press("Enter");
  }

  const summaryHeading = page.getByRole("heading", {
    name: "Session complete",
  });
  await expect(summaryHeading).toBeVisible();
  await expect(summaryHeading).toBeFocused();
});

test("200% text zoom on a 7-button modal level wraps without horizontal page overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/practice/melody-phrygian-1");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Answer ♭2", exact: true }),
  ).toBeEnabled();

  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });

  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
});
