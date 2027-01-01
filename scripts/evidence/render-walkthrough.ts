import {
  type BuildMetrics,
  buildMetricsSchema,
  type WalkthroughInput,
  walkthroughInputSchema,
} from "./schema";

const ROUTE_LINE_RE = /^\s*[┌├└│]\s*([○●ƒ])\s+(\S+)/;

/**
 * Parses `next build` stdout/stderr to count static/SSG pre-rendered routes
 * (`○` / `●`) vs dynamic server routes (`ƒ`) and flag static Tone.js leaks.
 */
export function parseNextBuildMetrics(buildOutput: string): BuildMetrics {
  const staticRoutes: string[] = [];
  const dynamicRoutePaths: string[] = [];

  for (const line of buildOutput.split(/\r?\n/)) {
    const match = ROUTE_LINE_RE.exec(line);
    if (match === null) continue;
    const marker = match[1];
    const route = match[2];
    if (marker === undefined || route === undefined) continue;
    if (marker === "ƒ") {
      dynamicRoutePaths.push(route);
    } else {
      staticRoutes.push(route);
    }
  }

  const toneStaticLeakDetected =
    /tone\/build|Tone\.js bundled in initial/i.test(buildOutput);

  return buildMetricsSchema.parse({
    prerenderedRoutes: staticRoutes.length,
    dynamicRoutes: dynamicRoutePaths.length,
    staticRoutes,
    dynamicRoutePaths,
    toneStaticLeakDetected,
  });
}

function renderChecksSection(input: WalkthroughInput): string {
  const rows = input.checks.map(
    (c) =>
      `| ${c.name} | \`${c.command}\` | **${c.status.toUpperCase()}** | ${c.summary} |`,
  );
  return [
    "## Mechanical Proof Ledger",
    "",
    "| Check | Command | Status | Summary |",
    "| --- | --- | --- | --- |",
    ...rows,
  ].join("\n");
}

function renderBuildMetricsSection(metrics: BuildMetrics): string {
  return [
    "### Build & Pre-render Invariants",
    "",
    `- Pre-rendered static/SSG routes: **${metrics.prerenderedRoutes}**`,
    `- Dynamic routes: **${metrics.dynamicRoutes}**`,
    `- Tone.js static bundle leak detected: **${metrics.toneStaticLeakDetected ? "YES" : "No"}**`,
  ].join("\n");
}

function renderVisualSection(
  visual: NonNullable<WalkthroughInput["visualMatrix"]>,
): string {
  const rows = visual.captures.map(
    (c) =>
      `| ${c.surface} | \`${c.route}\` | ${c.viewport} | ${c.theme} | ${c.axeBlockingViolations} | \`${c.screenshotPath}\` |`,
  );
  return [
    "## Visual & Accessibility Matrix",
    "",
    `Viewport \`${visual.viewport}\`: **${visual.totalCaptures}** captures, **${visual.totalBlockingViolations}** serious/critical WCAG 2.2 AA violations.`,
    "",
    "| Surface | Route | Viewport | Theme | Blocking a11y | Screenshot |",
    "| --- | --- | --- | --- | --- | --- |",
    ...rows,
  ].join("\n");
}

function renderDomainSection(
  domain: NonNullable<WalkthroughInput["domainProof"]>,
): string {
  const rows = domain.levels.map(
    (lvl) =>
      `| \`${lvl.levelId}\` | ${lvl.exercise} | ${lvl.seedsChecked} | ${lvl.distinctKeys} | ${lvl.midiMin}–${lvl.midiMax} | ${lvl.maxLeapSemitones ?? "n/a"} | ${lvl.longestIdenticalAnswerStreak} |`,
  );
  return [
    "## Domain / Musical Proof",
    "",
    `Generator v${domain.questionGeneratorVersion} checked **${domain.seedsPerLevel}** seeds across **${domain.levelCount}** levels.`,
    "",
    "| Level | Exercise | Seeds | Distinct Keys | MIDI Range | Max Leap (st) | Max Repeat Streak |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    ...rows,
  ].join("\n");
}

/** Renders a validated Walkthrough Evidence Pack in Markdown. */
export function renderWalkthroughMarkdown(rawInput: WalkthroughInput): string {
  const input = walkthroughInputSchema.parse(rawInput);

  const sections: string[] = [
    `# Walkthrough Evidence Pack: ${input.title}`,
    "",
    `- **Branch:** \`${input.branch}\``,
    `- **Verdict:** **${input.verdict}**`,
    "",
    "## Executive Summary & Architecture Delta",
    "",
    input.summary,
    "",
    "```mermaid",
    input.architectureMermaid.trim(),
    "```",
    "",
    renderChecksSection(input),
  ];

  if (input.buildMetrics !== undefined) {
    sections.push("", renderBuildMetricsSection(input.buildMetrics));
  }

  if (input.visualMatrix !== undefined) {
    sections.push("", renderVisualSection(input.visualMatrix));
  }

  if (input.domainProof !== undefined) {
    sections.push("", renderDomainSection(input.domainProof));
  }

  sections.push(
    "",
    "## What Could Not Be Verified",
    "",
    ...input.unverifiedGaps.map((gap) => `- [ ] ${gap}`),
    "",
    "## High-Risk Diff Pointers",
    "",
    ...(input.highRiskHunks.length > 0
      ? input.highRiskHunks.map(
          (h) => `- \`${h.file}:${h.lines}\` — ${h.reason}`,
        )
      : ["- None flagged in this change."]),
    "",
    "## Defend This in an Interview",
    "",
    ...input.interviewQa.flatMap((qa, idx) => [
      `${idx + 1}. **${qa.question}**`,
      `   ${qa.answer}`,
    ]),
    "",
    "## New Dependencies",
    "",
    ...(input.newDependencies.length > 0
      ? input.newDependencies.map(
          (d) => `- \`${d.name}@${d.version}\` — ${d.justification}`,
        )
      : ["- None."]),
  );

  return sections.join("\n") + "\n";
}
