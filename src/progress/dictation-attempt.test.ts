import { describe, expect, it } from "vitest";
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
import { exampleAttempt } from "./example-attempt.testutil";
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
  levelId: "melody-major-5",
  seed: 123456,
  generatorVersion: 1,
  key: parseKey("D major"),
  items: [note("F#4", "3", 2), note("E4", "2", 1), note("D4", "1", 0)],
  answers: ["3", "2", "1"],
};

const ANSWERED_AT = new Date(Date.UTC(2026, 10, 25, 9, 30));

describe("dictationAttempt", () => {
  it("turns a hand-worked result into the attempt to store", () => {
    const attempt = dictationAttempt(result(QUESTION, ["3", "3", "1"]), {
      id: exampleAttempt().id,
      answeredAt: ANSWERED_AT,
    });
    expect(attempt).toEqual(exampleAttempt());
    // Field order too, since it is the order in storage.
    expect(JSON.stringify(attempt)).toBe(JSON.stringify(exampleAttempt()));
  });

  it("stores the phrase replays the engine counts as question replays", () => {
    const attempt = dictationAttempt(
      { ...result(QUESTION, ["3", "2", "1"]), questionReplays: 7 },
      { id: exampleAttempt().id, answeredAt: ANSWERED_AT },
    );
    expect(attempt.phraseReplays).toBe(7);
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
    const attempt = dictationAttempt(result(octaves, ["1", "5"]), {
      id: exampleAttempt().id,
      answeredAt: ANSWERED_AT,
    });
    expect(attempt.key).toBe("Ab major");
    expect(attempt.items.map((item) => item.asked)).toEqual([
      { degree: "1", scalePosition: 7 },
      { degree: "5", scalePosition: -3 },
    ]);
  });

  it("gives an attempt the schema accepts for questions from every level", () => {
    for (const level of LEVELS) {
      for (let seed = 0; seed < 50; seed += 1) {
        const question = makeQuestion(level.id, seed * 7919);
        const given = question.answers.map(() => "1");
        const attempt = dictationAttempt(result(question, given), {
          id: exampleAttempt().id,
          answeredAt: ANSWERED_AT,
        });
        expect(attemptSchema.safeParse(attempt).success).toBe(true);
        expect(attempt.items.map((item) => item.asked.scalePosition)).toEqual(
          question.items.map((item) => item.position),
        );
      }
    }
  });
});
