import { z } from "zod";

export const visualCaptureEntrySchema = z.object({
  route: z.string().min(1),
  surface: z.string().min(1),
  theme: z.enum(["light", "dark"]),
  viewport: z.enum(["phone", "desktop"]),
  screenshotPath: z.string().min(1),
  axeBlockingViolations: z.number().int().min(0),
});

export type VisualCaptureEntry = z.infer<typeof visualCaptureEntrySchema>;

export const visualMatrixReportSchema = z.object({
  generatedAt: z.string().min(1),
  baseUrl: z.string().min(1),
  viewport: z.enum(["phone", "desktop"]),
  totalCaptures: z.number().int().min(0),
  totalBlockingViolations: z.number().int().min(0),
  captures: z.array(visualCaptureEntrySchema),
});

export type VisualMatrixReport = z.infer<typeof visualMatrixReportSchema>;

export const sampleQuestionSchema = z.object({
  seed: z.number().int().min(0),
  key: z.string().min(1),
  answers: z.array(z.string().min(1)).min(1),
  midiMin: z.number().int().min(0).max(127),
  midiMax: z.number().int().min(0).max(127),
});

export type SampleQuestion = z.infer<typeof sampleQuestionSchema>;

export const levelDomainProofSchema = z.object({
  levelId: z.string().min(1),
  skillId: z.string().min(1),
  exercise: z.enum(["melody", "harmony"]),
  seedsChecked: z.number().int().positive(),
  distinctKeys: z.number().int().positive(),
  keyDistribution: z.record(z.string(), z.number().int().positive()),
  midiMin: z.number().int().min(0).max(127),
  midiMax: z.number().int().min(0).max(127),
  maxLeapSemitones: z.number().int().min(0).nullable(),
  longestIdenticalAnswerStreak: z.number().int().min(1),
  samples: z.array(sampleQuestionSchema).min(1),
});

export type LevelDomainProof = z.infer<typeof levelDomainProofSchema>;

export const domainProofReportSchema = z.object({
  generatedAt: z.string().min(1),
  questionGeneratorVersion: z.number().int().positive(),
  seedsPerLevel: z.number().int().positive(),
  levelCount: z.number().int().positive(),
  levels: z.array(levelDomainProofSchema).min(1),
});

export type DomainProofReport = z.infer<typeof domainProofReportSchema>;

export const checkResultSchema = z.object({
  name: z.string().min(1),
  command: z.string().min(1),
  status: z.enum(["pass", "fail", "skipped"]),
  summary: z.string().min(1),
});

export type CheckResult = z.infer<typeof checkResultSchema>;

export const buildMetricsSchema = z.object({
  prerenderedRoutes: z.number().int().min(0),
  dynamicRoutes: z.number().int().min(0),
  staticRoutes: z.array(z.string()),
  dynamicRoutePaths: z.array(z.string()),
  toneStaticLeakDetected: z.boolean(),
});

export type BuildMetrics = z.infer<typeof buildMetricsSchema>;

export const highRiskHunkSchema = z.object({
  file: z.string().min(1),
  lines: z.string().min(1),
  reason: z.string().min(1),
});

export type HighRiskHunk = z.infer<typeof highRiskHunkSchema>;

export const interviewQaSchema = z.object({
  question: z.string().min(1),
  answer: z.string().min(1),
});

export type InterviewQa = z.infer<typeof interviewQaSchema>;

export const newDependencySchema = z.object({
  name: z.string().min(1),
  version: z.string().min(1),
  justification: z.string().min(1),
});

export type NewDependency = z.infer<typeof newDependencySchema>;

export const walkthroughInputSchema = z.object({
  title: z.string().min(1),
  branch: z.string().min(1),
  verdict: z.enum(["READY FOR REVIEW", "BLOCKED"]),
  summary: z.string().min(1),
  architectureMermaid: z.string().min(1),
  checks: z.array(checkResultSchema).min(1),
  buildMetrics: buildMetricsSchema.optional(),
  visualMatrix: visualMatrixReportSchema.optional(),
  domainProof: domainProofReportSchema.optional(),
  unverifiedGaps: z.array(z.string().min(1)).min(1),
  highRiskHunks: z.array(highRiskHunkSchema),
  interviewQa: z.array(interviewQaSchema).min(1),
  newDependencies: z.array(newDependencySchema),
});

export type WalkthroughInput = z.infer<typeof walkthroughInputSchema>;

export const decisionCardOptionSchema = z.object({
  id: z.enum(["approve", "reject", "snooze", "modify"]),
  label: z.string().min(1),
  description: z.string().min(1),
  recommended: z.boolean().default(false),
});

export type DecisionCardOption = z.infer<typeof decisionCardOptionSchema>;

export const decisionCardSchema = z.object({
  id: z.string().min(1),
  createdAt: z.string().min(1),
  outcome: z.enum([
    "delivery",
    "security-deps",
    "ux-guardian",
    "musicality-audit",
    "ops-readiness",
    "rule-pruner",
  ]),
  urgency: z.enum(["low", "normal", "high", "critical"]),
  title: z.string().min(1),
  twoSentenceSummary: z.string().min(1),
  evidenceArtifactPath: z.string().min(1),
  branch: z.string().min(1).optional(),
  highRiskHunks: z.array(highRiskHunkSchema),
  interviewBrief: z.array(z.string().min(1)).min(1),
  options: z.array(decisionCardOptionSchema).min(1),
});

export type DecisionCard = z.infer<typeof decisionCardSchema>;

export const musicalityAnomalySchema = z.object({
  levelId: z.string().min(1),
  severity: z.enum(["warn", "fail"]),
  metric: z.string().min(1),
  detail: z.string().min(1),
});

export type MusicalityAnomaly = z.infer<typeof musicalityAnomalySchema>;

export const levelMusicalityStatsSchema = z.object({
  levelId: z.string().min(1),
  skillId: z.string().min(1),
  exercise: z.enum(["melody", "harmony"]),
  seedsChecked: z.number().int().positive(),
  expectedPoolSize: z.number().int().positive(),
  distinctKeys: z.number().int().positive(),
  minKeyCount: z.number().int().min(0),
  maxKeyCount: z.number().int().positive(),
  maxKeySkewRatio: z.number().positive(),
  answerCounts: z.record(z.string(), z.number().int().positive()),
  midiMin: z.number().int().min(0).max(127),
  midiMax: z.number().int().min(0).max(127),
  maxLeapSemitones: z.number().int().min(0).nullable(),
  meanVoiceMovementSemitones: z.number().min(0).nullable(),
  longestIdenticalAnswerStreak: z.number().int().min(1),
});

export type LevelMusicalityStats = z.infer<typeof levelMusicalityStatsSchema>;

export const musicalityAuditReportSchema = z.object({
  generatedAt: z.string().min(1),
  questionGeneratorVersion: z.number().int().positive(),
  seedsPerLevel: z.number().int().positive(),
  levelCount: z.number().int().positive(),
  anomalyCount: z.number().int().min(0),
  anomalies: z.array(musicalityAnomalySchema),
  levels: z.array(levelMusicalityStatsSchema).min(1),
});

export type MusicalityAuditReport = z.infer<typeof musicalityAuditReportSchema>;

export const headerCheckSchema = z.object({
  header: z.string().min(1),
  status: z.enum(["pass", "fail"]),
  detail: z.string().min(1),
});

export type HeaderCheck = z.infer<typeof headerCheckSchema>;

export const pitrDrillStatusSchema = z.object({
  nextDrillDue: z.string().min(1).nullable(),
  daysUntilDue: z.number().int().nullable(),
  status: z.enum(["ok", "due-soon", "overdue", "unknown"]),
  source: z.string().min(1),
});

export type PitrDrillStatus = z.infer<typeof pitrDrillStatusSchema>;

export const opsReadinessReportSchema = z.object({
  generatedAt: z.string().min(1),
  siteUrl: z.string().min(1),
  offline: z.boolean(),
  liveHealth: z.object({
    status: z.enum(["pass", "fail", "skipped"]),
    httpStatus: z.number().int().nullable(),
    liveCommit: z.string().nullable(),
    expectedCommit: z.string().nullable(),
    matchesMain: z.boolean().nullable(),
    detail: z.string().min(1),
  }),
  securityHeaders: z.object({
    status: z.enum(["pass", "fail", "skipped"]),
    checks: z.array(headerCheckSchema),
  }),
  pitrDrill: pitrDrillStatusSchema,
  lineBudgets: z.object({
    status: z.enum(["pass", "fail"]),
    agentsMdLines: z.number().int().min(0),
    claudeMdLines: z.number().int().min(0),
    skillLineCounts: z.record(z.string(), z.number().int().min(0)),
    violations: z.array(z.string()),
  }),
});

export type OpsReadinessReport = z.infer<typeof opsReadinessReportSchema>;
