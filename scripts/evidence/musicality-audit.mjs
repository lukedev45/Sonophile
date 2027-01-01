import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(THIS_DIR, "../..");

function parseArgs(argv) {
  let seeds = 10000;
  let out = ".evidence/latest/musicality-audit.json";
  for (const arg of argv) {
    if (arg === "--") continue;
    if (arg.startsWith("--seeds=")) {
      const parsed = Number.parseInt(arg.slice("--seeds=".length), 10);
      if (!Number.isInteger(parsed) || parsed <= 0) {
        throw new Error(`--seeds must be a positive integer, got ${arg}`);
      }
      seeds = parsed;
    } else if (arg.startsWith("--out=")) {
      const val = arg.slice("--out=".length).trim();
      if (!val) throw new Error("--out cannot be empty");
      out = val;
    }
  }
  return { seeds, out };
}

async function main() {
  const { seeds, out } = parseArgs(process.argv.slice(2));
  const server = await createServer({
    root: REPO_ROOT,
    server: { middlewareMode: true },
    appType: "custom",
    logLevel: "error",
    optimizeDeps: { noDiscovery: true },
    resolve: {
      alias: {
        "@": path.resolve(REPO_ROOT, "src"),
      },
    },
  });

  try {
    const exercises = await server.ssrLoadModule("/src/exercises/index.ts");
    const theory = await server.ssrLoadModule("/src/theory/index.ts");
    const rules = await server.ssrLoadModule(
      "/scripts/evidence/audit-rules.ts",
    );
    const schema = await server.ssrLoadModule("/scripts/evidence/schema.ts");

    const levelStats = [];
    const allAnomalies = [];

    for (const level of exercises.LEVELS) {
      const pool = exercises.KEY_POOLS[level.keyPool];
      const expectedPoolSize = pool.length;
      const keyCounts = new Map();
      const answerCounts = {};
      let midiMin = 127;
      let midiMax = 0;
      let maxLeap = level.exercise === "melody" ? 0 : null;
      let movementSum = 0;
      let movementCount = 0;
      let prevAnswerKey = null;
      let currentStreak = 0;
      let longestStreak = 1;

      for (let seed = 1; seed <= seeds; seed += 1) {
        const question = exercises.makeQuestion(level.id, seed);
        const keyLabel = theory.formatKey(question.key);
        keyCounts.set(keyLabel, (keyCounts.get(keyLabel) ?? 0) + 1);

        for (const ans of question.answers) {
          answerCounts[ans] = (answerCounts[ans] ?? 0) + 1;
        }

        const answerKey = question.answers.join("|");
        if (answerKey === prevAnswerKey) {
          currentStreak += 1;
        } else {
          prevAnswerKey = answerKey;
          currentStreak = 1;
        }
        if (currentStreak > longestStreak) {
          longestStreak = currentStreak;
        }

        if (question.exercise === "melody") {
          const midis = question.items.map((n) => theory.midiNumber(n.pitch));
          for (const m of midis) {
            if (m < midiMin) midiMin = m;
            if (m > midiMax) midiMax = m;
          }
          if (maxLeap !== null) {
            for (let i = 1; i < midis.length; i += 1) {
              const leap = Math.abs(midis[i] - midis[i - 1]);
              if (leap > maxLeap) maxLeap = leap;
            }
          }
        } else {
          const voicings = theory.voiceChords(question.key, question.items);
          for (let i = 0; i < voicings.length; i += 1) {
            const v = voicings[i];
            const pitches = [v.bass, ...v.upper];
            for (const p of pitches) {
              const m = theory.midiNumber(p);
              if (m < midiMin) midiMin = m;
              if (m > midiMax) midiMax = m;
            }
            if (i > 0) {
              const prev = voicings[i - 1];
              let stepMovement = 0;
              for (let voiceIdx = 0; voiceIdx < 3; voiceIdx += 1) {
                stepMovement += Math.abs(
                  theory.midiNumber(v.upper[voiceIdx]) -
                    theory.midiNumber(prev.upper[voiceIdx]),
                );
              }
              movementSum += stepMovement;
              movementCount += 1;
            }
          }
        }
      }

      const distinctKeys = keyCounts.size;
      const counts = [...keyCounts.values()];
      const minKeyCount =
        distinctKeys < expectedPoolSize ? 0 : Math.min(...counts);
      const maxKeyCount = Math.max(...counts);
      const maxKeySkewRatio =
        minKeyCount > 0 ? Number((maxKeyCount / minKeyCount).toFixed(3)) : 999;

      const stats = {
        levelId: level.id,
        skillId: level.skillId,
        exercise: level.exercise,
        seedsChecked: seeds,
        expectedPoolSize,
        distinctKeys,
        minKeyCount,
        maxKeyCount,
        maxKeySkewRatio,
        answerCounts,
        midiMin,
        midiMax,
        maxLeapSemitones: maxLeap,
        meanVoiceMovementSemitones:
          movementCount > 0
            ? Number((movementSum / movementCount).toFixed(2))
            : null,
        longestIdenticalAnswerStreak: longestStreak,
      };
      levelStats.push(stats);
      allAnomalies.push(...rules.evaluateMusicalityLevel(stats));
    }

    const report = schema.musicalityAuditReportSchema.parse({
      generatedAt: new Date().toISOString(),
      questionGeneratorVersion: exercises.QUESTION_GENERATOR_VERSION,
      seedsPerLevel: seeds,
      levelCount: levelStats.length,
      anomalyCount: allAnomalies.length,
      anomalies: allAnomalies,
      levels: levelStats,
    });

    const outPath = path.resolve(REPO_ROOT, out);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + "\n", "utf8");

    console.log(
      `Musicality audit (${seeds} seeds/level, ${report.levelCount} levels, generator v${report.questionGeneratorVersion}) -> ${path.relative(REPO_ROOT, outPath)}`,
    );
    for (const lvl of levelStats) {
      console.log(
        `  ${lvl.levelId.padEnd(22)} keys=${lvl.distinctKeys}/${lvl.expectedPoolSize} skew=${lvl.maxKeySkewRatio.toFixed(2)} midi=${lvl.midiMin}-${lvl.midiMax} move=${String(lvl.meanVoiceMovementSemitones ?? "n/a").padStart(4)} streak=${lvl.longestIdenticalAnswerStreak}`,
      );
    }
    if (allAnomalies.length > 0) {
      console.log(`Anomalies (${allAnomalies.length}):`);
      for (const a of allAnomalies) {
        console.log(
          `  [${a.severity.toUpperCase()}] ${a.levelId} (${a.metric}): ${a.detail}`,
        );
      }
    } else {
      console.log("Anomalies: 0");
    }

    if (allAnomalies.some((a) => a.severity === "fail")) {
      process.exitCode = 1;
    }
  } finally {
    await server.close();
  }
}

await main();
