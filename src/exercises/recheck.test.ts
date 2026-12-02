import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { formatKey, MAX_SEED } from "@/theory";
import { degreeAnswers } from "./dictation";
import { harmonyAnswers } from "./harmony";
import { type Level, LEVELS } from "./levels";
import { makeQuestion, QUESTION_GENERATOR_VERSION } from "./question";
import { recheckAnswers, type RecheckInput } from "./recheck";

function validInputFor(levelId: string, seed: number): RecheckInput {
  const question = makeQuestion(levelId, seed);
  return {
    levelId,
    seed,
    generatorVersion: question.generatorVersion,
    key: formatKey(question.key),
    exercise: question.exercise,
    given: [...question.answers],
  };
}

function vocabularyFor(level: Level): readonly string[] {
  return level.exercise === "melody"
    ? degreeAnswers(level.mode)
    : harmonyAnswers(level);
}

function differentAnswer(
  vocabulary: readonly string[],
  expected: string,
): string {
  const other = vocabulary.find((candidate) => candidate !== expected);
  if (other === undefined) {
    throw new Error(`No alternative answer in vocabulary for ${expected}`);
  }
  return other;
}

describe("recheckAnswers", () => {
  describe("rejections", () => {
    it("rejects an unsupported generator version", () => {
      const base = validInputFor("melody-major-1", 42);

      for (const generatorVersion of [
        0,
        QUESTION_GENERATOR_VERSION + 1,
        1.5,
        Number.NaN,
      ]) {
        const result = recheckAnswers({ ...base, generatorVersion });
        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect(result.reason).toBe("unsupported_generator_version");
          expect(result.message.length).toBeGreaterThan(0);
        }
      }
    });

    it("rejects seeds outside [0, MAX_SEED] or non-integers", () => {
      const base = validInputFor("melody-major-1", 42);

      for (const seed of [
        -1,
        MAX_SEED + 1,
        1.5,
        Number.NaN,
        Number.POSITIVE_INFINITY,
        Number.NEGATIVE_INFINITY,
      ]) {
        const result = recheckAnswers({ ...base, seed });
        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect(result.reason).toBe("seed_out_of_range");
        }
      }
    });

    it("rejects an unknown level id", () => {
      const base = validInputFor("melody-major-1", 42);

      for (const levelId of ["", "melody-major-99", "unknown"]) {
        const result = recheckAnswers({ ...base, levelId });
        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect(result.reason).toBe("unknown_level");
        }
      }
    });

    it("rejects an explicit exercise that disagrees with the level", () => {
      const melody = validInputFor("melody-major-1", 7);
      const melodyResult = recheckAnswers({ ...melody, exercise: "harmony" });
      expect(melodyResult.ok).toBe(false);
      if (!melodyResult.ok) {
        expect(melodyResult.reason).toBe("exercise_mismatch");
      }

      const harmony = validInputFor("harmony-major-1", 7);
      const harmonyResult = recheckAnswers({ ...harmony, exercise: "melody" });
      expect(harmonyResult.ok).toBe(false);
      if (!harmonyResult.ok) {
        expect(harmonyResult.reason).toBe("exercise_mismatch");
      }
    });

    it("rejects a key that differs from the regenerated question", () => {
      const base = validInputFor("melody-major-1", 42);
      const wrongKey = base.key === "C major" ? "G major" : "C major";

      const result = recheckAnswers({ ...base, key: wrongKey });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.reason).toBe("key_mismatch");
      }
    });

    it("rejects too few or too many answers", () => {
      const base = validInputFor("melody-major-5", 123);

      const empty = recheckAnswers({ ...base, given: [] });
      expect(empty.ok).toBe(false);
      if (!empty.ok) {
        expect(empty.reason).toBe("wrong_answer_count");
      }

      const tooFew = recheckAnswers({
        ...base,
        given: base.given.slice(0, -1),
      });
      expect(tooFew.ok).toBe(false);
      if (!tooFew.ok) {
        expect(tooFew.reason).toBe("wrong_answer_count");
      }

      const tooMany = recheckAnswers({
        ...base,
        given: [...base.given, "1"],
      });
      expect(tooMany.ok).toBe(false);
      if (!tooMany.ok) {
        expect(tooMany.reason).toBe("wrong_answer_count");
      }
    });

    it("rejects answers outside the melody mode's vocabulary", () => {
      const major = validInputFor("melody-major-1", 10);
      for (const badAnswer of ["b3", "8", "I", ""]) {
        const result = recheckAnswers({ ...major, given: [badAnswer] });
        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect(result.reason).toBe("invalid_answer");
        }
      }

      const minor = validInputFor("melody-minor-1", 10);
      const minorResult = recheckAnswers({ ...minor, given: ["3"] });
      expect(minorResult.ok).toBe(false);
      if (!minorResult.ok) {
        expect(minorResult.reason).toBe("invalid_answer");
      }

      const lydian = validInputFor("melody-lydian-1", 10);
      const lydianResult = recheckAnswers({ ...lydian, given: ["4"] });
      expect(lydianResult.ok).toBe(false);
      if (!lydianResult.ok) {
        expect(lydianResult.reason).toBe("invalid_answer");
      }
    });

    it("rejects harmony answers outside the specific level's chord vocabulary", () => {
      // harmony-major-1 only teaches I, IV, V — vi is a real numeral, not in this level.
      const harmony1 = validInputFor("harmony-major-1", 10);
      for (const badAnswer of ["vi", "ii", "1", ""]) {
        const result = recheckAnswers({ ...harmony1, given: [badAnswer] });
        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect(result.reason).toBe("invalid_answer");
        }
      }
    });
  });

  describe("re-marking", () => {
    it("marks right answers as correct regardless of client claims", () => {
      const input = validInputFor("melody-major-5", 2026);
      const result = recheckAnswers({
        levelId: input.levelId,
        seed: input.seed,
        generatorVersion: input.generatorVersion,
        key: input.key,
        given: input.given,
      });

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.fullyCorrect).toBe(true);
        expect(result.marks).toEqual(
          input.given.map((answer) => ({
            asked: answer,
            given: answer,
            correct: true,
          })),
        );
      }
    });

    it("marks wrong answers as wrong in melody and harmony", () => {
      const melodyLevel = LEVELS.find((l) => l.id === "melody-minor-6");
      const harmonyLevel = LEVELS.find((l) => l.id === "harmony-major-9");
      if (melodyLevel === undefined || harmonyLevel === undefined) {
        throw new Error("Expected standard melody and harmony levels");
      }

      const melodyInput = validInputFor(melodyLevel.id, 99);
      const melodyVocab = vocabularyFor(melodyLevel);
      const wrongMelody = melodyInput.given.map((expected, index) =>
        index === 1 ? differentAnswer(melodyVocab, expected) : expected,
      );
      const melodyResult = recheckAnswers({
        ...melodyInput,
        given: wrongMelody,
      });

      expect(melodyResult.ok).toBe(true);
      if (melodyResult.ok) {
        expect(melodyResult.fullyCorrect).toBe(false);
        expect(melodyResult.marks.map((m) => m.correct)).toEqual([
          true,
          false,
          true,
          true,
        ]);
      }

      const harmonyInput = validInputFor(harmonyLevel.id, 99);
      const harmonyVocab = vocabularyFor(harmonyLevel);
      const allWrongHarmony = harmonyInput.given.map((expected) =>
        differentAnswer(harmonyVocab, expected),
      );
      const harmonyResult = recheckAnswers({
        ...harmonyInput,
        given: allWrongHarmony,
      });

      expect(harmonyResult.ok).toBe(true);
      if (harmonyResult.ok) {
        expect(harmonyResult.fullyCorrect).toBe(false);
        expect(harmonyResult.marks.every((m) => !m.correct)).toBe(true);
      }
    });

    it("accepts boundary seeds 0 and MAX_SEED", () => {
      for (const seed of [0, MAX_SEED]) {
        const input = validInputFor("harmony-major-5", seed);
        const result = recheckAnswers(input);
        expect(result.ok).toBe(true);
        if (result.ok) {
          expect(result.fullyCorrect).toBe(true);
        }
      }
    });
  });

  describe("properties", () => {
    const levelArb = fc.constantFrom(...LEVELS);
    const seedArb = fc.integer({ min: 0, max: MAX_SEED });

    it("always re-checks a question's own expected answers as fully correct", () => {
      fc.assert(
        fc.property(levelArb, seedArb, (level, seed) => {
          const question = makeQuestion(level.id, seed);
          const result = recheckAnswers({
            levelId: level.id,
            seed,
            generatorVersion: question.generatorVersion,
            key: formatKey(question.key),
            exercise: question.exercise,
            given: question.answers,
          });

          expect(result.ok).toBe(true);
          if (!result.ok) return;

          expect(result.question).toEqual(question);
          expect(result.fullyCorrect).toBe(true);
          expect(result.marks).toHaveLength(question.answers.length);
          expect(result.marks.every((m) => m.correct)).toBe(true);
        }),
        { numRuns: 200 },
      );
    });

    it("marks a single mutated answer as wrong while preserving the rest", () => {
      fc.assert(
        fc.property(levelArb, seedArb, fc.nat(), (level, seed, indexPick) => {
          const question = makeQuestion(level.id, seed);
          const vocab = vocabularyFor(level);
          const mutateAt = indexPick % question.answers.length;
          const given = question.answers.map((expected, index) =>
            index === mutateAt ? differentAnswer(vocab, expected) : expected,
          );

          const result = recheckAnswers({
            levelId: level.id,
            seed,
            generatorVersion: question.generatorVersion,
            key: formatKey(question.key),
            given,
          });

          expect(result.ok).toBe(true);
          if (!result.ok) return;

          expect(result.fullyCorrect).toBe(false);
          result.marks.forEach((mark, index) => {
            expect(mark.correct).toBe(index !== mutateAt);
          });
        }),
        { numRuns: 150 },
      );
    });
  });
});
