import {
  type HeaderCheck,
  type LevelMusicalityStats,
  type MusicalityAnomaly,
  type PitrDrillStatus,
  pitrDrillStatusSchema,
} from "./schema";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TABLE_DATE_RE = /(\d{4}-\d{2}-\d{2})/;

function parseUtcDayMs(isoDate: string): number {
  if (!ISO_DATE_RE.test(isoDate)) {
    throw new Error(`Invalid ISO date (expected YYYY-MM-DD): ${isoDate}`);
  }
  const [yearStr, monthStr, dayStr] = isoDate.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  return Date.UTC(year, month - 1, day);
}

/**
 * Evaluates statistical musicality output for a single level and returns
 * any range, key-distribution, or answer-streak anomalies.
 */
export function evaluateMusicalityLevel(
  stats: LevelMusicalityStats,
): MusicalityAnomaly[] {
  const anomalies: MusicalityAnomaly[] = [];

  if (
    stats.seedsChecked >= 500 &&
    stats.distinctKeys < stats.expectedPoolSize
  ) {
    anomalies.push({
      levelId: stats.levelId,
      severity: "fail",
      metric: "distinctKeys",
      detail: `Observed ${stats.distinctKeys} of ${stats.expectedPoolSize} keys across ${stats.seedsChecked} seeds.`,
    });
  }

  if (stats.seedsChecked >= 1000 && stats.maxKeySkewRatio > 1.35) {
    anomalies.push({
      levelId: stats.levelId,
      severity: "warn",
      metric: "maxKeySkewRatio",
      detail: `Key skew ratio ${stats.maxKeySkewRatio.toFixed(2)} exceeds 1.35 (min=${stats.minKeyCount}, max=${stats.maxKeyCount}).`,
    });
  }

  const [minAllowed, maxAllowed] =
    stats.exercise === "melody" ? [36, 84] : [40, 79];
  if (stats.midiMin < minAllowed || stats.midiMax > maxAllowed) {
    anomalies.push({
      levelId: stats.levelId,
      severity: "fail",
      metric: "midiRange",
      detail: `MIDI range ${stats.midiMin}–${stats.midiMax} escapes ${stats.exercise} bounds (${minAllowed}–${maxAllowed}).`,
    });
  }

  if (stats.longestIdenticalAnswerStreak >= 8) {
    anomalies.push({
      levelId: stats.levelId,
      severity: "warn",
      metric: "longestIdenticalAnswerStreak",
      detail: `Longest identical answer streak reached ${stats.longestIdenticalAnswerStreak}.`,
    });
  }

  return anomalies;
}

/**
 * Parses the latest `Next drill due` date from `docs/runbook.md`'s
 * `Restore drill log` table and classifies it against `todayIsoDate`.
 */
export function parsePitrDrillDueDate(
  runbookMarkdown: string,
  todayIsoDate: string,
  source: string = "docs/runbook.md",
): PitrDrillStatus {
  const todayMs = parseUtcDayMs(todayIsoDate);
  const lines = runbookMarkdown.split(/\r?\n/);
  const headingIdx = lines.findIndex((line) =>
    /^#{2,3}\s+Restore drill log\s*$/i.test(line.trim()),
  );

  if (headingIdx < 0) {
    return pitrDrillStatusSchema.parse({
      nextDrillDue: null,
      daysUntilDue: null,
      status: "unknown",
      source,
    });
  }

  const tableRows: string[] = [];
  for (let i = headingIdx + 1; i < lines.length; i += 1) {
    const trimmed = (lines[i] ?? "").trim();
    if (!trimmed) continue;
    if (/^#/.test(trimmed)) break;
    if (!trimmed.startsWith("|")) continue;
    if (/^\|[\s:-]+\|/.test(trimmed)) continue;
    tableRows.push(trimmed);
  }

  // First pipe row is the header; data rows follow.
  const dataRows = tableRows.slice(1);
  const latestRow = dataRows[dataRows.length - 1];
  if (latestRow === undefined) {
    return pitrDrillStatusSchema.parse({
      nextDrillDue: null,
      daysUntilDue: null,
      status: "unknown",
      source,
    });
  }

  const cells = latestRow
    .split("|")
    .map((cell) => cell.trim())
    .filter((cell) => cell.length > 0);
  const lastCell = cells[cells.length - 1] ?? "";
  const match = TABLE_DATE_RE.exec(lastCell);
  const dueDate = match?.[1];

  if (dueDate === undefined) {
    return pitrDrillStatusSchema.parse({
      nextDrillDue: null,
      daysUntilDue: null,
      status: "unknown",
      source,
    });
  }

  const dueMs = parseUtcDayMs(dueDate);
  const daysUntilDue = Math.round((dueMs - todayMs) / 86_400_000);
  const status =
    daysUntilDue < 0 ? "overdue" : daysUntilDue <= 14 ? "due-soon" : "ok";

  return pitrDrillStatusSchema.parse({
    nextDrillDue: dueDate,
    daysUntilDue,
    status,
    source,
  });
}

/**
 * Checks live HTTP response headers against ADR 0039 security requirements.
 */
export function evaluateSecurityHeaders(
  rawHeaders: Readonly<Record<string, string | undefined>>,
): HeaderCheck[] {
  const headers = new Map<string, string>();
  for (const [key, value] of Object.entries(rawHeaders)) {
    if (value !== undefined) {
      headers.set(key.toLowerCase(), value);
    }
  }

  const csp = headers.get("content-security-policy") ?? "";
  const hsts = headers.get("strict-transport-security") ?? "";
  const nosniff = headers.get("x-content-type-options") ?? "";
  const referrer = headers.get("referrer-policy") ?? "";
  const frame = headers.get("x-frame-options") ?? "";
  const permissions = headers.get("permissions-policy") ?? "";
  const poweredBy = headers.get("x-powered-by");

  return [
    {
      header: "content-security-policy",
      status:
        csp.includes("frame-ancestors 'none'") &&
        csp.includes("object-src 'none'")
          ? "pass"
          : "fail",
      detail: csp ? "present" : "missing",
    },
    {
      header: "strict-transport-security",
      status: hsts.includes("max-age=31536000") ? "pass" : "fail",
      detail: hsts || "missing",
    },
    {
      header: "x-content-type-options",
      status: nosniff.toLowerCase() === "nosniff" ? "pass" : "fail",
      detail: nosniff || "missing",
    },
    {
      header: "referrer-policy",
      status:
        referrer.toLowerCase() === "strict-origin-when-cross-origin"
          ? "pass"
          : "fail",
      detail: referrer || "missing",
    },
    {
      header: "x-frame-options",
      status: frame.toUpperCase() === "DENY" ? "pass" : "fail",
      detail: frame || "missing",
    },
    {
      header: "permissions-policy",
      status: permissions.includes("camera=()") ? "pass" : "fail",
      detail: permissions || "missing",
    },
    {
      header: "x-powered-by",
      status: poweredBy === undefined ? "pass" : "fail",
      detail: poweredBy === undefined ? "absent" : `leaked: ${poweredBy}`,
    },
  ];
}
