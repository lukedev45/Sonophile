import { describe, expect, it } from "vitest";
import {
  parseNextBuildMetrics,
  renderWalkthroughMarkdown,
} from "../../scripts/evidence/render-walkthrough";
import {
  decisionCardSchema,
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
