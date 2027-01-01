import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(THIS_DIR, "../..");

function parseArgs(argv) {
  let offline = false;
  let siteUrl = "https://sonophile.co.uk";
  let today = new Date().toISOString().slice(0, 10);
  let out = ".evidence/latest/ops-readiness.json";

  for (const arg of argv) {
    if (arg === "--") continue;
    if (arg === "--offline") {
      offline = true;
    } else if (arg.startsWith("--site=")) {
      siteUrl = arg.slice("--site=".length).replace(/\/+$/, "");
    } else if (arg.startsWith("--today=")) {
      today = arg.slice("--today=".length).trim();
    } else if (arg.startsWith("--out=")) {
      const val = arg.slice("--out=".length).trim();
      if (!val) throw new Error("--out cannot be empty");
      out = val;
    }
  }
  return { offline, siteUrl, today, out };
}

function countLines(filePath) {
  const raw = fs.readFileSync(filePath, "utf8");
  if (!raw) return 0;
  const normalized = raw.endsWith("\n") ? raw.slice(0, -1) : raw;
  return normalized ? normalized.split(/\r?\n/).length : 0;
}

function checkLineBudgets() {
  const agentsPath = path.join(REPO_ROOT, "AGENTS.md");
  const claudePath = path.join(REPO_ROOT, "CLAUDE.md");
  const agentsMdLines = countLines(agentsPath);
  const claudeMdLines = countLines(claudePath);
  const claudeText = fs.readFileSync(claudePath, "utf8").trim();

  const violations = [];
  if (agentsMdLines > 80) {
    violations.push(`AGENTS.md has ${agentsMdLines} lines (cap: 80).`);
  }
  if (claudeMdLines !== 1 || claudeText !== "@AGENTS.md") {
    violations.push(
      `CLAUDE.md must contain only '@AGENTS.md' (got ${claudeMdLines} lines).`,
    );
  }

  const skillLineCounts = {};
  const skillsDir = path.join(REPO_ROOT, ".agents", "skills");
  if (fs.existsSync(skillsDir)) {
    for (const entry of fs.readdirSync(skillsDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const skillFile = path.join(skillsDir, entry.name, "SKILL.md");
      if (!fs.existsSync(skillFile)) continue;
      const lines = countLines(skillFile);
      skillLineCounts[entry.name] = lines;
      if (lines > 100) {
        violations.push(
          `.agents/skills/${entry.name}/SKILL.md has ${lines} lines (cap: 100).`,
        );
      }
    }
  }

  return {
    status: violations.length === 0 ? "pass" : "fail",
    agentsMdLines,
    claudeMdLines,
    skillLineCounts,
    violations,
  };
}

function expectedMainCommit() {
  for (const ref of ["origin/main", "main", "HEAD"]) {
    try {
      return execFileSync("git", ["rev-parse", ref], {
        cwd: REPO_ROOT,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }).trim();
    } catch {
      continue;
    }
  }
  return null;
}

async function checkLive(siteUrl, expectedCommit, evaluateSecurityHeaders) {
  let liveHealth;
  try {
    const res = await fetch(`${siteUrl}/api/health`, {
      signal: AbortSignal.timeout(10_000),
    });
    const text = await res.text();
    let parsed = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
    const liveCommit =
      parsed && typeof parsed.commit === "string" ? parsed.commit : null;
    const matchesMain =
      expectedCommit !== null && liveCommit !== null
        ? liveCommit === expectedCommit
        : null;
    const ok =
      res.ok &&
      parsed?.status === "ok" &&
      (matchesMain === null || matchesMain === true);

    liveHealth = {
      status: ok ? "pass" : "fail",
      httpStatus: res.status,
      liveCommit,
      expectedCommit,
      matchesMain,
      detail: ok
        ? `Live /api/health ok (${liveCommit ?? "unknown commit"})`
        : `Unexpected health response (HTTP ${res.status}, live=${liveCommit}, expected=${expectedCommit})`,
    };
  } catch (err) {
    liveHealth = {
      status: "fail",
      httpStatus: null,
      liveCommit: null,
      expectedCommit,
      matchesMain: null,
      detail: `Health request failed: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  let securityHeaders;
  try {
    const res = await fetch(`${siteUrl}/`, {
      signal: AbortSignal.timeout(10_000),
    });
    const headerObj = {};
    res.headers.forEach((value, key) => {
      headerObj[key] = value;
    });
    const checks = evaluateSecurityHeaders(headerObj);
    const anyFail = checks.some((c) => c.status === "fail");
    securityHeaders = {
      status: anyFail ? "fail" : "pass",
      checks,
    };
  } catch (err) {
    securityHeaders = {
      status: "fail",
      checks: [
        {
          header: "fetch",
          status: "fail",
          detail: err instanceof Error ? err.message : String(err),
        },
      ],
    };
  }

  return { liveHealth, securityHeaders };
}

async function main() {
  const { offline, siteUrl, today, out } = parseArgs(process.argv.slice(2));
  const server = await createServer({
    root: REPO_ROOT,
    server: { middlewareMode: true },
    appType: "custom",
    logLevel: "error",
    optimizeDeps: { noDiscovery: true },
  });

  try {
    const rules = await server.ssrLoadModule(
      "/scripts/evidence/audit-rules.ts",
    );
    const schema = await server.ssrLoadModule("/scripts/evidence/schema.ts");

    const runbookPath = path.join(REPO_ROOT, "docs", "runbook.md");
    const runbookText = fs.readFileSync(runbookPath, "utf8");
    const pitrDrill = rules.parsePitrDrillDueDate(runbookText, today);
    const lineBudgets = checkLineBudgets();
    const expectedCommit = expectedMainCommit();

    let liveHealth;
    let securityHeaders;
    if (offline) {
      liveHealth = {
        status: "skipped",
        httpStatus: null,
        liveCommit: null,
        expectedCommit,
        matchesMain: null,
        detail: "Skipped in --offline mode",
      };
      securityHeaders = {
        status: "skipped",
        checks: [],
      };
    } else {
      ({ liveHealth, securityHeaders } = await checkLive(
        siteUrl,
        expectedCommit,
        rules.evaluateSecurityHeaders,
      ));
    }

    const report = schema.opsReadinessReportSchema.parse({
      generatedAt: new Date().toISOString(),
      siteUrl,
      offline,
      liveHealth,
      securityHeaders,
      pitrDrill,
      lineBudgets,
    });

    const outPath = path.resolve(REPO_ROOT, out);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + "\n", "utf8");

    console.log(
      `Ops readiness (${offline ? "offline" : siteUrl}) -> ${path.relative(REPO_ROOT, outPath)}`,
    );
    console.log(
      `  Live health:      ${liveHealth.status} — ${liveHealth.detail}`,
    );
    console.log(
      `  Security headers: ${securityHeaders.status} (${securityHeaders.checks.length} checked)`,
    );
    console.log(
      `  PITR drill:       ${pitrDrill.status} (due=${pitrDrill.nextDrillDue ?? "unknown"}, days=${pitrDrill.daysUntilDue ?? "n/a"})`,
    );
    console.log(
      `  Line budgets:     ${lineBudgets.status} (AGENTS=${lineBudgets.agentsMdLines}/80, CLAUDE=${lineBudgets.claudeMdLines}/1)`,
    );

    const failed =
      liveHealth.status === "fail" ||
      securityHeaders.status === "fail" ||
      pitrDrill.status === "overdue" ||
      lineBudgets.status === "fail";
    if (failed) {
      process.exitCode = 1;
    }
  } finally {
    await server.close();
  }
}

await main();
