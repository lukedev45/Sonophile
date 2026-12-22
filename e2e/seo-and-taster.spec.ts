import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { answerButtonLabel } from "@/app/practice/format-answer";
import { TEST_SESSION_SEED } from "@/app/test-mode";
import { THEME_STORAGE_KEY } from "@/app/theme";
import { makeQuestion } from "@/exercises";
import { GUEST_PROGRESS_KEY } from "@/progress";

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

test("serves robots.txt, sitemap.xml and og:image metadata", async ({
  page,
  request,
}) => {
  const robotsRes = await request.get("/robots.txt");
  expect(robotsRes.status()).toBe(200);
  const robotsBody = await robotsRes.text();
  expect(robotsBody).toContain("Disallow: /lab");
  expect(robotsBody).toContain("Disallow: /account");
  expect(robotsBody).toContain("Disallow: /api/");
  expect(robotsBody).toContain("Sitemap: https://sonophile.co.uk/sitemap.xml");

  const sitemapRes = await request.get("/sitemap.xml");
  expect(sitemapRes.status()).toBe(200);
  const sitemapBody = await sitemapRes.text();
  expect(sitemapBody).toContain("https://sonophile.co.uk/practice");
  expect(sitemapBody).toContain(
    "https://sonophile.co.uk/practice/melody-major-1",
  );
  expect(sitemapBody).not.toContain("/lab");
  expect(sitemapBody).not.toContain("/account");

  await page.goto("/");
  const ogMeta = page.locator('meta[property="og:image"]');
  await expect(ogMeta).toHaveCount(1);
  const ogContent = await ogMeta.getAttribute("content");
  expect(ogContent).not.toBeNull();
  expect(ogContent?.startsWith("https://sonophile.co.uk/")).toBe(true);
  const ogUrl = new URL(ogContent ?? "");
  const ogRes = await request.get(`${ogUrl.pathname}${ogUrl.search}`);
  expect(ogRes.status()).toBe(200);
  expect(ogRes.headers()["content-type"]).toContain("image/png");
});

test("interactive landing taster plays, marks melody & harmony without touching guest storage, and passes WCAG 2.2 AA", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await expectNoSeriousA11yViolations(page, "/ (light, taster idle)");

  // Melody taster: Play sample -> answer right -> verify no localStorage write.
  const firstMelody = makeQuestion("melody-major-1", TEST_SESSION_SEED);
  const firstExpected = firstMelody.answers[0] ?? "1";
  await page.getByRole("button", { name: "Play sample" }).click();
  await expect(
    page.getByRole("button", {
      name: answerButtonLabel(firstExpected),
      exact: true,
    }),
  ).toBeEnabled();
  await expectNoSeriousA11yViolations(page, "/ (light, taster melody ready)");

  await page
    .getByRole("button", {
      name: answerButtonLabel(firstExpected),
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("status").filter({ hasText: "All right!" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      (key) => window.localStorage.getItem(key),
      GUEST_PROGRESS_KEY,
    ),
  ).toBeNull();

  // Try another advances the seed.
  await page.getByRole("button", { name: "Try another" }).click();
  const secondMelody = makeQuestion("melody-major-1", TEST_SESSION_SEED + 1);
  await expect(
    page.getByRole("button", {
      name: answerButtonLabel(secondMelody.answers[0] ?? "1"),
      exact: true,
    }),
  ).toBeEnabled();

  // Switch to harmony mode and check dark-mode feedback contrast too.
  await page.evaluate((themeKey) => {
    window.localStorage.setItem(themeKey, "dark");
    document.documentElement.dataset.theme = "dark";
  }, THEME_STORAGE_KEY);

  await page
    .getByRole("button", { name: "Chords (I, IV, V)", exact: true })
    .click();
  await page.getByRole("button", { name: "Play sample" }).click();
  const harmonySample = makeQuestion("harmony-major-1", TEST_SESSION_SEED + 2);
  const harmonyExpected = harmonySample.answers[0] ?? "I";
  const harmonyWrong = harmonyExpected === "I" ? "IV" : "I";
  await page
    .getByRole("button", {
      name: answerButtonLabel(harmonyWrong),
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("status").filter({ hasText: "Not quite" }),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(page, "/ (dark, taster harmony wrong)");

  expect(
    await page.evaluate(
      (key) => window.localStorage.getItem(key),
      GUEST_PROGRESS_KEY,
    ),
  ).toBeNull();
});
