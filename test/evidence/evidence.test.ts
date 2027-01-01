import { describe, expect, it } from "vitest";
import {
  evaluateMusicalityLevel,
  evaluateSecurityHeaders,
  parsePitrDrillDueDate,
} from "../../scripts/evidence/audit-rules";
import {
  parseNextBuildMetrics,
  renderWalkthroughMarkdown,
} from "../../scripts/evidence/render-walkthrough";
import {
  decisionCardSchema,
  type LevelMusicalityStats,
  musicalityAuditReportSchema,
  opsReadinessReportSchema,
  type WalkthroughInput,
  walkthroughInputSchema,
} from "../../scripts/evidence/schema";

function validWalkthroughInput(): WalkthroughInput {
  return {
    title: "Agent harness and evidence pipeline",
    branch: "feat/agent-harness-and-evidence-pipeline",
    verdict: "READY FOR REVIEW",
    summary:
      "Replaced monolithic prose rules with slim AGENTS.md, progressive skills, mechanical hooks, and an automated evidence collector.",
    architectureMermaid:
      "flowchart LR\n  Harness[.agents/] --> Checks[Evidence Scripts]\n  Checks --> Pack[Walkthrough Pack]",
    checks: [
      {
        name: "Unit tests",
        command: "pnpm test",
        status: "pass",
        summary: "100% coverage across pure modules",
      },
    ],
    buildMetrics: {
      prerenderedRoutes: 58,
      dynamicRoutes: 8,
      staticRoutes: ["/", "/practice"],
      dynamicRoutePaths: ["/api/health"],
      toneStaticLeakDetected: false,
    },
    visualMatrix: {
      generatedAt: "2027-01-01T12:00:00Z",
      baseUrl: "http://localhost:3101",
      viewport: "phone",
      totalCaptures: 2,
      totalBlockingViolations: 0,
      captures: [
        {
          route: "/",
          surface: "home",
          theme: "light",
          viewport: "phone",
          screenshotPath: ".evidence/latest/screenshots/home--phone--light.png",
          axeBlockingViolations: 0,
        },
        {
          route: "/",
          surface: "home",
          theme: "dark",
          viewport: "phone",
          screenshotPath: ".evidence/latest/screenshots/home--phone--dark.png",
          axeBlockingViolations: 0,
        },
      ],
    },
    domainProof: {
      generatedAt: "2027-01-01T12:00:00Z",
      questionGeneratorVersion: 1,
      seedsPerLevel: 20,
      levelCount: 1,
      levels: [
        {
          levelId: "melody-major-1",
          skillId: "melody-major",
          exercise: "melody",
          seedsChecked: 20,
          distinctKeys: 9,
          keyDistribution: { "C major": 3 },
          midiMin: 55,
          midiMax: 76,
          maxLeapSemitones: 7,
          longestIdenticalAnswerStreak: 2,
          samples: [
            {
              seed: 1,
              key: "C major",
              answers: ["3"],
              midiMin: 64,
              midiMax: 64,
            },
          ],
        },
      ],
    },
    unverifiedGaps: ["Real iPhone Safari AudioContext unlock on device"],
    highRiskHunks: [
      {
        file: ".agents/hooks/guard_commands.py",
        lines: "L1-L260",
        reason: "Blocks pushes to main and mutating AWS/Terraform commands",
      },
    ],
    interviewQa: [
      {
        question: "Why enforce safety in hooks instead of AGENTS.md prose?",
        answer:
          "Mechanical PreToolUse hooks reject forbidden edits or commands at zero token cost before execution.",
      },
    ],
    newDependencies: [],
  };
}

describe("evidence schemas", () => {
  it("accepts a complete WalkthroughInput and rejects missing gaps or interview Q&A", () => {
    const valid = validWalkthroughInput();
    expect(() => walkthroughInputSchema.parse(valid)).not.toThrow();

    expect(() =>
      walkthroughInputSchema.parse({ ...valid, unverifiedGaps: [] }),
    ).toThrow();

    expect(() =>
      walkthroughInputSchema.parse({ ...valid, interviewQa: [] }),
    ).toThrow();
  });

  it("validates DecisionCard payloads and rejects invalid urgency values", () => {
    const card = {
      id: "card-20270101-001",
      createdAt: "2027-01-01T12:00:00Z",
      outcome: "delivery",
      urgency: "normal",
      title: "Review Phase A+B harness PR",
      twoSentenceSummary:
        "Slimmed AGENTS.md and added mechanical hooks. Added deterministic visual and domain evidence scripts.",
      evidenceArtifactPath: ".evidence/latest/walkthrough.md",
      branch: "feat/agent-harness-and-evidence-pipeline",
      highRiskHunks: [],
      interviewBrief: ["Zero new runtime dependencies added."],
      options: [
        {
          id: "approve",
          label: "Approve & push branch",
          description: "Open PR against main",
          recommended: true,
        },
      ],
    };

    expect(() => decisionCardSchema.parse(card)).not.toThrow();
    expect(() =>
      decisionCardSchema.parse({ ...card, urgency: "whenever" }),
    ).toThrow();
  });
});

describe("parseNextBuildMetrics", () => {
  it("counts static/SSG prerendered routes vs dynamic routes accurately", () => {
    const sampleOutput = [
      "Route (app)",
      "┌ ○ /",
      "├ ○ /practice",
      "├ ● /practice/[levelId]",
      "├   ├ /practice/melody-major-1",
      "├ ƒ /api/health",
      "└ ƒ /api/attempts",
    ].join("\n");

    const metrics = parseNextBuildMetrics(sampleOutput);
    expect(metrics.prerenderedRoutes).toBe(3);
    expect(metrics.dynamicRoutes).toBe(2);
    expect(metrics.staticRoutes).toEqual([
      "/",
      "/practice",
      "/practice/[levelId]",
    ]);
    expect(metrics.dynamicRoutePaths).toEqual(["/api/health", "/api/attempts"]);
    expect(metrics.toneStaticLeakDetected).toBe(false);
  });
});

describe("renderWalkthroughMarkdown", () => {
  it("renders all required sections for READY FOR REVIEW and BLOCKED verdicts", () => {
    const readyMd = renderWalkthroughMarkdown(validWalkthroughInput());
    expect(readyMd).toContain("**READY FOR REVIEW**");
    expect(readyMd).toContain("```mermaid");
    expect(readyMd).toContain("## Mechanical Proof Ledger");
    expect(readyMd).toContain("Pre-rendered static/SSG routes: **58**");
    expect(readyMd).toContain("## Visual & Accessibility Matrix");
    expect(readyMd).toContain("## Domain / Musical Proof");
    expect(readyMd).toContain("## What Could Not Be Verified");
    expect(readyMd).toContain("## High-Risk Diff Pointers");
    expect(readyMd).toContain("## Defend This in an Interview");
    expect(readyMd).toContain("## New Dependencies");

    const blockedMd = renderWalkthroughMarkdown({
      ...validWalkthroughInput(),
      verdict: "BLOCKED",
      highRiskHunks: [],
    });
    expect(blockedMd).toContain("**BLOCKED**");
    expect(blockedMd).toContain("None flagged in this change.");
  });
});

function cleanMusicalityStats(
  overrides: Partial<LevelMusicalityStats> = {},
): LevelMusicalityStats {
  return {
    levelId: "melody-major-1",
    skillId: "melody-major",
    exercise: "melody",
    seedsChecked: 10000,
    expectedPoolSize: 9,
    distinctKeys: 9,
    minKeyCount: 1050,
    maxKeyCount: 1180,
    maxKeySkewRatio: 1.12,
    answerCounts: { "1": 3330, "3": 3340, "5": 3330 },
    midiMin: 55,
    midiMax: 78,
    maxLeapSemitones: 0,
    meanVoiceMovementSemitones: null,
    longestIdenticalAnswerStreak: 4,
    ...overrides,
  };
}

describe("audit rules and Phase D schemas", () => {
  it("evaluates musicality stats and detects missing keys, skew, MIDI range, and streaks", () => {
    expect(evaluateMusicalityLevel(cleanMusicalityStats())).toEqual([]);

    const anomalies = evaluateMusicalityLevel(
      cleanMusicalityStats({
        distinctKeys: 8,
        maxKeySkewRatio: 1.42,
        midiMin: 30,
        longestIdenticalAnswerStreak: 9,
      }),
    );

    expect(anomalies.map((a) => [a.metric, a.severity])).toEqual([
      ["distinctKeys", "fail"],
      ["maxKeySkewRatio", "warn"],
      ["midiRange", "fail"],
      ["longestIdenticalAnswerStreak", "warn"],
    ]);

    const report = musicalityAuditReportSchema.parse({
      generatedAt: "2027-01-01T14:00:00Z",
      questionGeneratorVersion: 1,
      seedsPerLevel: 10000,
      levelCount: 1,
      anomalyCount: anomalies.length,
      anomalies,
      levels: [cleanMusicalityStats()],
    });
    expect(report.anomalyCount).toBe(4);
  });

  it("parses PITR restore drill due dates across ok, due-soon, overdue, and unknown states", () => {
    const sampleRunbook = [
      "# Runbook",
      "### Restore drill log",
      "| Date (UTC) | Operator | Duration | Findings | Next drill due |",
      "| --- | --- | --- | --- | --- |",
      "| 2026-12-06 | Luke | 6m | Clean | 2027-03-06 |",
    ].join("\n");

    expect(parsePitrDrillDueDate(sampleRunbook, "2027-01-01")).toEqual({
      nextDrillDue: "2027-03-06",
      daysUntilDue: 64,
      status: "ok",
      source: "docs/runbook.md",
    });

    expect(parsePitrDrillDueDate(sampleRunbook, "2027-02-28").status).toBe(
      "due-soon",
    );
    expect(parsePitrDrillDueDate(sampleRunbook, "2027-03-07").status).toBe(
      "overdue",
    );
    expect(parsePitrDrillDueDate("# Empty", "2027-01-01").status).toBe(
      "unknown",
    );
  });

  it("verifies ADR 0039 security headers and rejects missing CSP or leaked X-Powered-By", () => {
    const passChecks = evaluateSecurityHeaders({
      "Content-Security-Policy":
        "default-src 'self'; frame-ancestors 'none'; object-src 'none'",
      "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "X-Frame-Options": "DENY",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    });
    expect(passChecks.every((c) => c.status === "pass")).toBe(true);

    const failChecks = evaluateSecurityHeaders({
      "X-Powered-By": "Next.js",
    });
    expect(
      failChecks.find((c) => c.header === "content-security-policy")?.status,
    ).toBe("fail");
    expect(failChecks.find((c) => c.header === "x-powered-by")?.status).toBe(
      "fail",
    );

    const opsReport = opsReadinessReportSchema.parse({
      generatedAt: "2027-01-01T14:00:00Z",
      siteUrl: "https://sonophile.co.uk",
      offline: false,
      liveHealth: {
        status: "pass",
        httpStatus: 200,
        liveCommit: "7c72c4c",
        expectedCommit: "7c72c4c",
        matchesMain: true,
        detail: "Live commit matches origin/main",
      },
      securityHeaders: {
        status: "pass",
        checks: passChecks,
      },
      pitrDrill: {
        nextDrillDue: "2027-03-06",
        daysUntilDue: 64,
        status: "ok",
        source: "docs/runbook.md",
      },
      lineBudgets: {
        status: "pass",
        agentsMdLines: 51,
        claudeMdLines: 1,
        skillLineCounts: { "music-theory": 29 },
        violations: [],
      },
    });
    expect(opsReport.liveHealth.matchesMain).toBe(true);
  });
});
