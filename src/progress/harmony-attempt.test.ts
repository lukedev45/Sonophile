import { describe, expect, it } from "vitest";
import { DEFAULT_INSTRUMENT } from "@/audio";
import {
  type HarmonyQuestion,
  LEVELS,
  makeQuestion,
  markAnswers,
  type QuestionResult,
} from "@/exercises";
import { type Chord, parseKey, parseRomanNumeral } from "@/theory";
import { exampleHarmonyAttempt, SESSION_IDS } from "./example-attempt.testutil";
import { harmonyAttempt } from "./harmony-attempt";
import { attemptSchema } from "./schema";

function result(
  question: HarmonyQuestion,
  given: string[],
): QuestionResult<Chord, string> {
  const marks = markAnswers(question.answers, given);
  return {
    index: 2,
    question,
    marks,
    fullyCorrect: marks.every((mark) => mark.correct),
    responseTimeMs: 5340,
    cadenceReplays: 0,
    questionReplays: 1,
  };
}

// The question behind exampleHarmonyAttempt: I IV V in G major.
const QUESTION: HarmonyQuestion = {
  exercise: "harmony",
  levelId: "harmony-major-5",
  seed: 7890,
  generatorVersion: 1,
  key: parseKey("G major"),
  items: ["I", "IV", "V"].map(parseRomanNumeral),
  answers: ["I", "IV", "V"],
};

const ANSWERED_AT = new Date(Date.UTC(2026, 10, 30, 14, 15));

const METADATA = {
  id: exampleHarmonyAttempt().id,
  sessionId: SESSION_IDS[1],
  sessionKind: "level" as const,
  instrument: DEFAULT_INSTRUMENT,
  answeredAt: ANSWERED_AT,
  timeZone: "Europe/London",
};

describe("harmonyAttempt", () => {
  it("turns a hand-worked result into the version 2 attempt to store", () => {
    const attempt = harmonyAttempt(result(QUESTION, ["I", "V", "V"]), METADATA);
    expect(attempt).toEqual(exampleHarmonyAttempt());
    // Field order too, since it is the order in storage.
    expect(JSON.stringify(attempt)).toBe(
      JSON.stringify(exampleHarmonyAttempt()),
    );
  });

  it("records questionReplays, sessionId, sessionKind, timeZone, instrument and fullyCorrect", () => {
    const attempt = harmonyAttempt(
      { ...result(QUESTION, ["I", "IV", "V"]), questionReplays: 4 },
      {
        id: METADATA.id,
        sessionId: SESSION_IDS[0],
        instrument: DEFAULT_INSTRUMENT,
        answeredAt: ANSWERED_AT,
      },
    );
    expect(attempt.exercise).toBe("harmony");
    expect(attempt.sessionId).toBe(SESSION_IDS[0]);
    expect(attempt.sessionKind).toBe("level");
    expect(attempt.timeZone).toBeNull();
    expect(attempt.instrument).toBe(DEFAULT_INSTRUMENT);
    expect(attempt.questionReplays).toBe(4);
    expect(attempt.fullyCorrect).toBe(true);
  });

  it("gives an attempt the schema accepts for questions from every harmony level", () => {
    for (const level of LEVELS) {
      if (level.exercise !== "harmony") continue;
      for (let seed = 0; seed < 50; seed += 1) {
        const question = makeQuestion(level.id, seed * 7919);
        if (question.exercise !== "harmony") continue;
        const given = question.answers.map((answer, index) =>
          index === 0 ? answer : "I",
        );
        const attempt = harmonyAttempt(result(question, given), METADATA);
        expect(attemptSchema.safeParse(attempt).success).toBe(true);
        expect(attempt.items.map((item) => item.asked.numeral)).toEqual(
          question.answers,
        );
      }
    }
  });
});
