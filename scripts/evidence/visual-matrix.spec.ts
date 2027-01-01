import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { THEME_STORAGE_KEY } from "@/app/theme";
import { makeQuestion, questionSeeds } from "@/exercises";
import {
  type Attempt,
  GUEST_PROGRESS_KEY,
  GUEST_SCHEMA_VERSION,
} from "@/progress";
import { formatKey } from "@/theory";
import { type VisualCaptureEntry, visualMatrixReportSchema } from "./schema";

const WCAG_TAGS = [
  "wcag2a",
  "wcag2aa",
  "wcag21a",
  "wcag21aa",
  "wcag22aa",
] as const;

type CaptureTarget = Readonly<{
  route: string;
  surface: string;
  seedStats?: boolean;
  startExercise?: boolean;
}>;

const DEFAULT_TARGETS: readonly CaptureTarget[] = [
  { route: "/", surface: "home" },
  { route: "/practice", surface: "practice-path" },
  { route: "/practice/melody-major-1", surface: "practice-start" },
  {
    route: "/practice/melody-major-1",
    surface: "practice-question",
    startExercise: true,
  },
  { route: "/stats", surface: "stats", seedStats: true },
  { route: "/sign-in", surface: "sign-in" },
  { route: "/privacy", surface: "privacy" },
];

function sampleGuestAttempts(): Attempt[] {
  const attempts: Attempt[] = [];
  const dayMs = 86_400_000;
  const now = Date.now();
  const seeds = questionSeeds(4100, 10);
  seeds.forEach((seed, index) => {
    const question = makeQuestion("melody-major-1", seed);
    if (question.exercise !== "melody") return;
    const asked = question.answers[0] ?? "1";
    const wrong = index < 2;
    const given = wrong ? (asked === "1" ? "3" : "1") : asked;
    attempts.push({
      id: randomUUID(),
      sessionId: randomUUID(),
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
      answeredAt: new Date(now - dayMs + index * 60_000).toISOString(),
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
  return attempts;
}

async function countBlockingA11y(page: Page): Promise<number> {
  const results = await new AxeBuilder({ page })
    .withTags([...WCAG_TAGS])
    .analyze();
  return results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  ).length;
}

function selectedTargets(): readonly CaptureTarget[] {
  const filterRaw = process.env.EVIDENCE_ROUTES;
  if (filterRaw === undefined || filterRaw.trim() === "") {
    return DEFAULT_TARGETS;
  }
  const wanted = new Set(
    filterRaw
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.length > 0),
  );
  const filtered = DEFAULT_TARGETS.filter((t) => wanted.has(t.route));
  return filtered.length > 0 ? filtered : DEFAULT_TARGETS;
}

test("capture visual and WCAG 2.2 AA matrix across light and dark themes", async ({
  page,
}, testInfo) => {
  const viewportName =
    testInfo.project.name === "desktop" ? "desktop" : "phone";
  const outDir = path.resolve(
    process.cwd(),
    process.env.EVIDENCE_OUT_DIR ?? ".evidence/latest",
  );
  const shotsDir = path.join(outDir, "screenshots");
  fs.mkdirSync(shotsDir, { recursive: true });

  const targets = selectedTargets();
  const captures: VisualCaptureEntry[] = [];
  const seededAttempts = sampleGuestAttempts();

  for (const theme of ["light", "dark"] as const) {
    for (const target of targets) {
      await page.addInitScript(
        ({
          themeKey,
          themeVal,
          progressKey,
          schemaVersion,
          attempts,
          seedStats,
        }) => {
          window.localStorage.setItem(themeKey, themeVal);
          if (seedStats) {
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
          } else {
            window.localStorage.removeItem(progressKey);
          }
        },
        {
          themeKey: THEME_STORAGE_KEY,
          themeVal: theme,
          progressKey: GUEST_PROGRESS_KEY,
          schemaVersion: GUEST_SCHEMA_VERSION,
          attempts: seededAttempts,
          seedStats: target.seedStats === true,
        },
      );

      await page.goto(target.route, { waitUntil: "networkidle" });
      if (target.startExercise) {
        await page.getByRole("button", { name: "Start", exact: true }).click();
        await expect(
          page.getByRole("heading", { name: "Question 1 of 10" }),
        ).toBeVisible();
      }

      const blocking = await countBlockingA11y(page);
      const filename = `${target.surface}--${viewportName}--${theme}.png`;
      const absShot = path.join(shotsDir, filename);
      await page.screenshot({ path: absShot, fullPage: true });

      captures.push({
        route: target.route,
        surface: target.surface,
        theme,
        viewport: viewportName,
        screenshotPath: path.relative(process.cwd(), absShot),
        axeBlockingViolations: blocking,
      });
    }
  }

  const totalBlocking = captures.reduce(
    (sum, c) => sum + c.axeBlockingViolations,
    0,
  );
  const report = visualMatrixReportSchema.parse({
    generatedAt: new Date().toISOString(),
    baseUrl: testInfo.project.use.baseURL ?? "http://localhost:3101",
    viewport: viewportName,
    totalCaptures: captures.length,
    totalBlockingViolations: totalBlocking,
    captures,
  });

  const reportPath = path.join(outDir, `visual-matrix-${viewportName}.json`);
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + "\n", "utf8");

  if (process.env.EVIDENCE_COLLECT_ONLY !== "1") {
    expect(totalBlocking).toBe(0);
  }
});
