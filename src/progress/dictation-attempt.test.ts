import { describe, expect, it } from "vitest";
import { DEFAULT_INSTRUMENT } from "@/audio";
import {
  LEVELS,
  makeQuestion,
  markAnswers,
  type MelodyQuestion,
  type QuestionResult,
} from "@/exercises";
import {
  type MelodyNote,
  parseKey,
  parsePitch,
  parseScaleDegree,
} from "@/theory";
import { dictationAttempt } from "./dictation-attempt";
import { exampleAttempt, SESSION_IDS } from "./example-attempt.testutil";
import { attemptSchema } from "./schema";

function note(pitch: string, degree: string, position: number): MelodyNote {
  return {
    pitch: parsePitch(pitch),
    degree: parseScaleDegree(degree),
    position,
  };
}

function result(
  question: MelodyQuestion,
  given: string[],
): QuestionResult<MelodyNote, string> {
  const marks = markAnswers(question.answers, given);
  return {
    index: 4,
    question,
    marks,
    fullyCorrect: marks.every((mark) => mark.correct),
    responseTimeMs: 4210,
    cadenceReplays: 1,
    questionReplays: 2,
  };
}

// The question behind exampleAttempt: F#4 E4 D4 in D major.
const QUESTION: MelodyQuestion = {
  exercise: "melody",
  levelId: "melody-major-5",
  seed: 123456,
  generatorVersion: 1,
  key: parseKey("D major"),
  items: [note("F#4", "3", 2), note("E4", "2", 1), note("D4", "1", 0)],
  answers: ["3", "2", "1"],
};

const ANSWERED_AT = new Date(Date.UTC(2026, 10, 25, 9, 30));

const METADATA = {
  id: exampleAttempt().id,
  sessionId: SESSION_IDS[0],
  sessionKind: "level" as const,
  instrument: DEFAULT_INSTRUMENT,
  answeredAt: ANSWERED_AT,
  timeZone: "Europe/London",
};

describe("dictationAttempt", () => {
  it("turns a hand-worked result into the version 2 attempt to store", () => {
    const attempt = dictationAttempt(
      result(QUESTION, ["3", "3", "1"]),
      METADATA,
    );
    expect(attempt).toEqual(exampleAttempt());
    // Field order too, since it is the order in storage.
    expect(JSON.stringify(attempt)).toBe(JSON.stringify(exampleAttempt()));
  });

  it("records questionReplays, sessionId, sessionKind, timeZone and instrument (defaulting optional fields)", () => {
    const attempt = dictationAttempt(
      { ...result(QUESTION, ["3", "2", "1"]), questionReplays: 7 },
      {
        id: METADATA.id,
        sessionId: SESSION_IDS[1],
        instrument: DEFAULT_INSTRUMENT,
        answeredAt: ANSWERED_AT,
      },
    );
    expect(attempt.exercise).toBe("melody");
    expect(attempt.sessionId).toBe(SESSION_IDS[1]);
    expect(attempt.sessionKind).toBe("level");
    expect(attempt.timeZone).toBeNull();
    expect(attempt.instrument).toBe(DEFAULT_INSTRUMENT);
    expect(attempt.questionReplays).toBe(7);
    expect(attempt.fullyCorrect).toBe(true);
  });

  // The same degree an octave apart is the same answer, but the attempt
  // still records which octave was asked.
  it("records each note's scale position, including octave", () => {
    const octaves: MelodyQuestion = {
      ...QUESTION,
      key: parseKey("Ab major"),
      items: [note("Ab4", "1", 7), note("Eb3", "5", -3)],
      answers: ["1", "5"],
    };
    const attempt = dictationAttempt(result(octaves, ["1", "5"]), METADATA);
    expect(attempt.key).toBe("Ab major");
    expect(attempt.items.map((item) => item.asked)).toEqual([
      { degree: "1", scalePosition: 7 },
      { degree: "5", scalePosition: -3 },
    ]);
  });

  it("gives an attempt the schema accepts for questions from every melody level", () => {
    for (const level of LEVELS) {
      if (level.exercise !== "melody") continue;
      for (let seed = 0; seed < 50; seed += 1) {
        const question = makeQuestion(level.id, seed * 7919);
        if (question.exercise !== "melody") continue;
        const given = question.answers.map((answer, index) =>
          index === 0 ? answer : "1",
        );
        const attempt = dictationAttempt(result(question, given), METADATA);
        expect(attemptSchema.safeParse(attempt).success).toBe(true);
        expect(attempt.items.map((item) => item.asked.scalePosition)).toEqual(
          question.items.map((item) => item.position),
        );
      }
    }
  });

  it("stores minor-key attempts with b3, b6 and b7 in the version 2 schema", () => {
    const minorQuestion: MelodyQuestion = {
      exercise: "melody",
      levelId: "melody-minor-5",
      seed: 42,
      generatorVersion: 1,
      key: parseKey("Eb minor"),
      items: [note("Gb4", "b3", 2), note("Cb5", "b6", 5), note("Db5", "b7", 6)],
      answers: ["b3", "b6", "b7"],
    };
    const attempt = dictationAttempt(
      result(minorQuestion, ["b3", "b7", "b6"]),
      METADATA,
    );
    expect(attemptSchema.safeParse(attempt).success).toBe(true);
    expect(attempt.key).toBe("Eb minor");
    expect(attempt.items.map((item) => item.asked.degree)).toEqual([
      "b3",
      "b6",
      "b7",
    ]);
    expect(attempt.items.map((item) => item.given)).toEqual(["b3", "b7", "b6"]);
  });
});
