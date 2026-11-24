import { describe, expect, it } from "vitest";
import { parseKey } from "@/theory";
import { markAnswers, type QuestionResult } from "./marking";
import { summarizeSession } from "./summary";

const VOCABULARY = ["1", "2", "3", "4", "5", "6", "7"];

function result(
  asked: string[],
  given: string[],
): QuestionResult<string, string> {
  const marks = markAnswers(asked, given);
  return {
    index: 0,
    question: {
      levelId: "test-level",
      seed: 0,
      generatorVersion: 1,
      key: parseKey("C major"),
      items: asked,
      answers: asked,
    },
    marks,
    fullyCorrect: marks.every((mark) => mark.correct),
    responseTimeMs: 1000,
    cadenceReplays: 0,
    questionReplays: 0,
  };
}

describe("summarizeSession", () => {
  it("counts questions fully right, notes right and the percentage, rounded", () => {
    const summary = summarizeSession(
      [result(["1"], ["1"]), result(["3", "4", "5"], ["3", "5", "5"])],
      VOCABULARY,
    );
    expect(summary).toMatchObject({
      questions: 2,
      fullyCorrect: 1,
      itemsCorrect: 3,
      itemsTotal: 4,
      percentCorrect: 75,
    });
    // 2 of 3 is 66.67%, which rounds up.
    expect(
      summarizeSession([result(["1", "2", "3"], ["1", "2", "4"])], VOCABULARY)
        .percentCorrect,
    ).toBe(67);
    // 1 of 8 is 12.5%: halves round up.
    expect(
      summarizeSession(
        [
          result(
            ["1", "2", "3", "4", "5", "6", "7", "1"],
            ["1", "1", "1", "1", "1", "1", "1", "2"],
          ),
        ],
        VOCABULARY,
      ).percentCorrect,
    ).toBe(13);
  });

  it("lists each confused pair with its count, most frequent first", () => {
    const summary = summarizeSession(
      [
        result(["7", "4"], ["6", "5"]),
        result(["4", "1", "4"], ["5", "3", "5"]),
        result(["3"], ["5"]),
      ],
      VOCABULARY,
    );
    // Ties are in vocabulary order of the degree asked, then the one given.
    expect(summary.confusions).toEqual([
      { asked: "4", given: "5", count: 3 },
      { asked: "1", given: "3", count: 1 },
      { asked: "3", given: "5", count: 1 },
      { asked: "7", given: "6", count: 1 },
    ]);
  });

  it("orders ties by the vocabulary, not alphabetically", () => {
    const numerals = ["I", "ii", "iii", "IV", "V", "vi", "vii°"];
    const summary = summarizeSession(
      [result(["V", "IV", "ii"], ["I", "I", "I"])],
      numerals,
    );
    expect(summary.confusions.map((pair) => pair.asked)).toEqual([
      "ii",
      "IV",
      "V",
    ]);
  });

  it("orders ties with the same degree asked by the one given", () => {
    const summary = summarizeSession(
      [result(["4", "4"], ["6", "5"])],
      VOCABULARY,
    );
    expect(summary.confusions.map((pair) => pair.given)).toEqual(["5", "6"]);
  });

  it("has no confusions when every answer is right", () => {
    const summary = summarizeSession(
      [result(["1", "2"], ["1", "2"])],
      VOCABULARY,
    );
    expect(summary.confusions).toEqual([]);
    expect(summary.percentCorrect).toBe(100);
  });

  it("gives zeros for a session with no answered questions", () => {
    expect(summarizeSession([], VOCABULARY)).toEqual({
      questions: 0,
      fullyCorrect: 0,
      itemsCorrect: 0,
      itemsTotal: 0,
      percentCorrect: 0,
      confusions: [],
    });
  });
});
