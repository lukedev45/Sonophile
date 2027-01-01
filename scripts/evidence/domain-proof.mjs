import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(THIS_DIR, "../..");
const SAMPLE_SEEDS = [1, 42, 1337];

function parseArgs(argv) {
  let seeds = 200;
  let out = ".evidence/latest/domain-proof.json";
  for (const arg of argv) {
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

function questionMidiValues(question, theory) {
  if (question.exercise === "melody") {
    return question.items.map((note) => theory.midiNumber(note.pitch));
  }
  const voicings = theory.voiceChords(question.key, question.items);
  const midis = [];
  for (const voicing of voicings) {
    midis.push(theory.midiNumber(voicing.bass));
    for (const upperPitch of voicing.upper) {
      midis.push(theory.midiNumber(upperPitch));
    }
  }
  return midis;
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

    const levelProofs = [];
    for (const level of exercises.LEVELS) {
      const keyDistribution = {};
      let midiMin = 127;
      let midiMax = 0;
      let maxLeap = level.exercise === "melody" ? 0 : null;
      let prevAnswerKey = null;
      let currentStreak = 0;
      let longestStreak = 1;
      const samples = [];
      const wantedSamples = new Set(SAMPLE_SEEDS.filter((s) => s <= seeds));
      if (wantedSamples.size === 0) wantedSamples.add(1);

      for (let seed = 1; seed <= seeds; seed += 1) {
        const question = exercises.makeQuestion(level.id, seed);
        const keyLabel = theory.formatKey(question.key);
        keyDistribution[keyLabel] = (keyDistribution[keyLabel] ?? 0) + 1;

        const midis = questionMidiValues(question, theory);
        let qMin = 127;
        let qMax = 0;
        for (const m of midis) {
          if (m < midiMin) midiMin = m;
          if (m > midiMax) midiMax = m;
          if (m < qMin) qMin = m;
          if (m > qMax) qMax = m;
        }

        if (question.exercise === "melody" && maxLeap !== null) {
          for (let i = 1; i < midis.length; i += 1) {
            const leap = Math.abs(midis[i] - midis[i - 1]);
            if (leap > maxLeap) maxLeap = leap;
          }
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

        if (wantedSamples.has(seed)) {
          samples.push({
            seed,
            key: keyLabel,
            answers: [...question.answers],
            midiMin: qMin,
            midiMax: qMax,
          });
        }
      }

      levelProofs.push({
        levelId: level.id,
        skillId: level.skillId,
        exercise: level.exercise,
        seedsChecked: seeds,
        distinctKeys: Object.keys(keyDistribution).length,
        keyDistribution,
        midiMin,
        midiMax,
        maxLeapSemitones: maxLeap,
        longestIdenticalAnswerStreak: longestStreak,
        samples,
      });
    }

    const report = {
      generatedAt: new Date().toISOString(),
      questionGeneratorVersion: exercises.QUESTION_GENERATOR_VERSION,
      seedsPerLevel: seeds,
      levelCount: levelProofs.length,
      levels: levelProofs,
    };

    const outPath = path.resolve(REPO_ROOT, out);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + "\n", "utf8");

    console.log(
      `Domain proof (${seeds} seeds/level, generator v${report.questionGeneratorVersion}) -> ${path.relative(REPO_ROOT, outPath)}`,
    );
    for (const lvl of levelProofs) {
      console.log(
        `  ${lvl.levelId.padEnd(22)} keys=${String(lvl.distinctKeys).padStart(2)} midi=${lvl.midiMin}-${lvl.midiMax} maxLeap=${String(lvl.maxLeapSemitones ?? "n/a").padStart(3)} maxRepeat=${lvl.longestIdenticalAnswerStreak}`,
      );
    }
  } finally {
    await server.close();
  }
}

await main();
