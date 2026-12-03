import { describe, expect, it } from "vitest";
import { parseKey } from "@/theory";
import {
  questionVocabulary,
  reduceSession,
  type Session,
  type SessionEffect,
  type SessionEvent,
  startSession,
} from "./engine";
import type { QuestionResult } from "./marking";
import { makeQuestion, type MelodyQuestion, type Question } from "./question";

const VOCABULARY = ["1", "2", "3", "4", "5", "6", "7"] as const;
type Degree = (typeof VOCABULARY)[number];
type TestSession = Session<string, Degree>;
type TestEffect = SessionEffect<string, Degree>;
type TestEvent = SessionEvent<Degree>;

// A question whose items are just labels: the engine never looks inside them.
function question(answers: Degree[], seed = 0): Question<string, Degree> {
  return {
    levelId: "test-level",
    seed,
    generatorVersion: 1,
    key: parseKey("C major"),
    items: answers.map((_, index) => `note ${index + 1}`),
    answers,
  };
}

// An event, or a function that makes one from the session it is sent to (for
// a playbackEnded, which must name the playback that is current then).
type Step<Item, A extends string> =
  SessionEvent<A> | ((session: Session<Item, A>) => SessionEvent<A>);
type TestStep = Step<string, Degree>;

function run<Item, A extends string>(
  session: Session<Item, A>,
  steps: readonly Step<Item, A>[],
): { session: Session<Item, A>; effects: SessionEffect<Item, A>[] } {
  let current = session;
  const effects: SessionEffect<Item, A>[] = [];
  for (const step of steps) {
    const event = typeof step === "function" ? step(current) : step;
    const result = reduceSession(current, event);
    current = result.session;
    effects.push(...result.effects);
  }
  return { session: current, effects };
}

/** The current playback finishes at `at` milliseconds. */
function ended(at: number) {
  return <Item, A extends string>(
    session: Session<Item, A>,
  ): SessionEvent<A> => ({
    type: "playbackEnded",
    playbackId: session.playbackId,
    at,
  });
}

const enter = (answer: Degree, at = 0): TestEvent => ({
  type: "enter",
  answer,
  at,
});

// Events that name no answer fit a session with any vocabulary.
const START: readonly SessionEvent<never>[] = [
  { type: "start" },
  { type: "loaded" },
];

function phaseOf(session: TestSession): string {
  return session.phase.name;
}

function recorded(effects: readonly TestEffect[]) {
  return effects.flatMap((effect) =>
    effect.type === "record" ? [effect.result] : [],
  );
}

describe("a full ten-question session, driven only by events", () => {
  // Hand-worked: what is asked, what is answered, and what the summary must
  // say. Wrong answers are marked with the confusion they add.
  const QUESTIONS = [
    question(["1"]),
    question(["3"]), // answered 5: 3→5
    question(["5"]),
    question(["1", "2"]),
    question(["3", "4"]), // answered 3 5: 4→5
    question(["5", "4", "3"]),
    question(["1", "7", "1"]), // answered 1 6 1: 7→6
    question(["3", "2", "1", "7"]),
    question(["4", "5", "6", "5", "4"]), // answered 5 5 6 5 5: 4→5 twice
    question(["1", "3", "5", "1"]), // answered 3 3 5 1: 1→3
  ];
  const GIVEN: Degree[][] = [
    ["1"],
    ["5"],
    ["5"],
    ["1", "2"],
    ["3", "5"],
    ["5", "4", "3"],
    ["1", "6", "1"],
    ["3", "2", "1", "7"],
    ["5", "5", "6", "5", "5"],
    ["3", "3", "5", "1"],
  ];

  // Question n (from 0) is first heard by 10,000n + 1,000 ms and its last
  // answer comes 1,000(n + 1) ms later, so response times are 1 s to 10 s.
  function answerQuestion(index: number): TestStep[] {
    const heardAt = 10_000 * index + 1000;
    const answers = GIVEN[index] ?? [];
    const lastAt = heardAt + 1000 * (index + 1);
    const steps: TestStep[] = [ended(heardAt)];
    if (index === 1) {
      // Question 2: replay the cadence once and the phrase twice. The end of
      // each replay must not move the start of the response time.
      steps.push(
        { type: "replay", sound: "cadence" },
        ended(heardAt + 100),
        { type: "replay", sound: "question" },
        { type: "replay", sound: "question" },
        ended(heardAt + 200),
      );
    }
    if (index === 4) {
      // Question 5: a wrong first try, deleted and entered again.
      steps.push(enter("4", heardAt + 10), { type: "erase" });
    }
    answers.forEach((answer, position) => {
      const last = position === answers.length - 1;
      steps.push(enter(answer, last ? lastAt : heardAt + 1));
    });
    steps.push({ type: "next" });
    return steps;
  }

  const SCRIPT: TestStep[] = [
    ...START,
    ...QUESTIONS.flatMap((_, index) => answerQuestion(index)),
  ];

  it("ends at the hand-worked summary", () => {
    const { session } = run(startSession(QUESTIONS, VOCABULARY), SCRIPT);
    expect(session.phase).toEqual({
      name: "summary",
      summary: {
        questions: 10,
        fullyCorrect: 5,
        itemsCorrect: 20,
        itemsTotal: 26,
        percentCorrect: 77, // 20 of 26 is 76.9%
        confusions: [
          { asked: "4", given: "5", count: 3 },
          { asked: "1", given: "3", count: 1 },
          { asked: "3", given: "5", count: 1 },
          { asked: "7", given: "6", count: 1 },
        ],
      },
    });
  });

  it("records each question once, with its marks, replays and response time", () => {
    const { session, effects } = run(
      startSession(QUESTIONS, VOCABULARY),
      SCRIPT,
    );
    const results = recorded(effects);
    expect(session.results).toEqual(results);
    expect(results.map((result) => result.index)).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9,
    ]);
    expect(results.map((result) => result.question)).toEqual(QUESTIONS);
    expect(
      results.map((result) => result.marks.map((mark) => mark.given)),
    ).toEqual(GIVEN);
    expect(results.map((result) => result.fullyCorrect)).toEqual([
      true,
      false,
      true,
      true,
      false,
      true,
      false,
      true,
      false,
      false,
    ]);
    expect(results.map((result) => result.responseTimeMs)).toEqual([
      1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000, 9000, 10000,
    ]);
    expect(
      results.map((result) => [result.cadenceReplays, result.questionReplays]),
    ).toEqual([
      [0, 0],
      [1, 2],
      [0, 0],
      [0, 0],
      [0, 0],
      [0, 0],
      [0, 0],
      [0, 0],
      [0, 0],
      [0, 0],
    ]);
  });

  it("asks the UI to load once, play each question and replay, and stop", () => {
    const { effects } = run(startSession(QUESTIONS, VOCABULARY), SCRIPT);
    const plays = effects.flatMap((effect) =>
      effect.type === "play" ? [effect.sound] : [],
    );
    expect(effects.filter((effect) => effect.type === "load")).toHaveLength(1);
    expect(plays).toEqual([
      "cadence-then-question",
      "cadence-then-question",
      "cadence",
      "question",
      "question",
      ...Array<string>(8).fill("cadence-then-question"),
    ]);
    // One stop as each question is answered, one at the summary.
    expect(effects.filter((effect) => effect.type === "stop")).toHaveLength(11);
    // Every playback has a new id, counting from 1.
    expect(
      effects.flatMap((effect) =>
        effect.type === "play" ? [effect.playbackId] : [],
      ),
    ).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  });
});

describe("startSession", () => {
  it("waits for the Start tap", () => {
    const session = startSession([question(["1"])], VOCABULARY);
    expect(session.phase).toEqual({ name: "ready", loadFailed: false });
    expect(session.results).toEqual([]);
    expect(session.playbackId).toBe(0);
    expect(session.vocabulary).toEqual(VOCABULARY);
  });

  it("needs at least one question", () => {
    expect(() => startSession([], VOCABULARY)).toThrow(
      new RangeError("A session needs at least one question"),
    );
  });

  it("needs every question to have items, one answer each", () => {
    expect(() =>
      startSession([{ ...question(["1"]), items: [] }], VOCABULARY),
    ).toThrow(
      new RangeError(
        "Question 1 has 0 items and 1 answers; it needs one answer per item, and at least one item",
      ),
    );
    expect(() =>
      startSession([question(["1"]), question([])], VOCABULARY),
    ).toThrow(RangeError);
  });

  it("needs every expected answer to be in the vocabulary", () => {
    expect(() => startSession([question(["1", "2"])], ["1", "3"])).toThrow(
      new RangeError(
        'Question 1 expects "2", which is not in the answer vocabulary',
      ),
    );
  });

  it("supports per-question vocabularies and enforces each question's own allowed answers", () => {
    expect(() =>
      startSession([question(["1"]), question(["3"])], VOCABULARY, [["1"]]),
    ).toThrow(new RangeError("2 questions need 2 vocabularies, not 1"));

    expect(() =>
      startSession([question(["4"])], VOCABULARY, [["1", "3", "5"]]),
    ).toThrow(
      new RangeError(
        'Question 1 expects "4", which is not in the answer vocabulary',
      ),
    );

    const session = startSession(
      [question(["1"]), question(["6"])],
      VOCABULARY,
      [
        ["1", "3", "5"],
        ["1", "2", "3", "4", "5", "6"],
      ],
    );
    expect(questionVocabulary(session, 0)).toEqual(["1", "3", "5"]);
    expect(questionVocabulary(session, 1)).toEqual([
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
    ]);

    const answeringFirst = run(session, [...START, ended(100)]).session;
    // "6" is in session.vocabulary, but NOT allowed on question 1.
    const rejected = reduceSession(answeringFirst, enter("6", 200));
    expect(rejected.session).toBe(answeringFirst);
    expect(rejected.effects).toEqual([]);

    // Answering question 1 with "1", moving to question 2, then "6" IS allowed.
    const finished = run(answeringFirst, [
      enter("1", 200),
      { type: "next" },
      ended(300),
      enter("6", 400),
      { type: "next" },
    ]).session;
    expect(finished.phase).toMatchObject({
      name: "summary",
      summary: { questions: 2, fullyCorrect: 2, percentCorrect: 100 },
    });
  });
});

describe("loading", () => {
  it("starts loading on Start, then plays the cadence and the first question", () => {
    const ready = startSession([question(["1"])], VOCABULARY);
    const loading = reduceSession(ready, { type: "start" });
    expect(phaseOf(loading.session)).toBe("loading");
    expect(loading.effects).toEqual([{ type: "load" }]);

    const listening = reduceSession(loading.session, { type: "loaded" });
    expect(listening.session.phase).toEqual({
      name: "listening",
      current: {
        index: 0,
        entries: [],
        cadenceReplays: 0,
        questionReplays: 0,
        heardAt: null,
      },
    });
    expect(listening.effects).toEqual([
      { type: "play", sound: "cadence-then-question", playbackId: 1 },
    ]);
  });

  it("goes back to waiting for Start if loading fails, and can try again", () => {
    const failed = run(startSession([question(["1"])], VOCABULARY), [
      { type: "start" },
      { type: "loadFailed" },
    ]);
    expect(failed.session.phase).toEqual({ name: "ready", loadFailed: true });
    expect(failed.effects).toEqual([{ type: "load" }]);
    const retry = reduceSession(failed.session, { type: "start" });
    expect(phaseOf(retry.session)).toBe("loading");
    expect(retry.effects).toEqual([{ type: "load" }]);
  });

  it("returns cleanly to ready without an error when loading is cancelled", () => {
    const cancelled = run(startSession([question(["1"])], VOCABULARY), [
      { type: "start" },
      { type: "cancelLoad" },
    ]);
    expect(cancelled.session.phase).toEqual({
      name: "ready",
      loadFailed: false,
    });
    expect(cancelled.effects).toEqual([{ type: "load" }]);
  });
});

describe("listening and answering", () => {
  const twoNotes = () =>
    run(startSession([question(["3", "4"]), question(["5"])], VOCABULARY), [
      ...START,
    ]).session;

  it("switches answers on when the first hearing ends, noting when", () => {
    const { session } = run(twoNotes(), [ended(1234)]);
    expect(session.phase).toEqual({
      name: "answering",
      current: {
        index: 0,
        entries: [],
        cadenceReplays: 0,
        questionReplays: 0,
        heardAt: 1234,
      },
    });
  });

  it("keeps entered notes through a replay, counting cadence and phrase replays separately", () => {
    const { session, effects } = run(twoNotes(), [
      ended(1000),
      enter("3"),
      { type: "replay", sound: "cadence" },
    ]);
    expect(session.phase).toMatchObject({
      name: "listening",
      current: { entries: ["3"], cadenceReplays: 1, questionReplays: 0 },
    });
    expect(effects.at(-1)).toEqual({
      type: "play",
      sound: "cadence",
      playbackId: 2,
    });

    const back = run(session, [ended(5000)]);
    expect(back.session.phase).toMatchObject({
      name: "answering",
      current: { entries: ["3"], cadenceReplays: 1, heardAt: 1000 },
    });

    const phrase = run(back.session, [{ type: "replay", sound: "question" }]);
    expect(phrase.session.phase).toMatchObject({
      name: "listening",
      current: { entries: ["3"], cadenceReplays: 1, questionReplays: 1 },
    });
    expect(phrase.effects).toEqual([
      { type: "play", sound: "question", playbackId: 3 },
    ]);
  });

  it("accepts answers and replays while a replay is playing", () => {
    const { session, effects } = run(twoNotes(), [
      ended(1000),
      { type: "replay", sound: "question" },
      enter("3"),
      { type: "replay", sound: "question" },
    ]);
    expect(session.phase).toMatchObject({
      name: "listening",
      current: { entries: ["3"], questionReplays: 2 },
    });
    expect(effects.at(-1)).toMatchObject({ type: "play", playbackId: 3 });
  });

  it("ignores the end of a playback that a newer one replaced", () => {
    const replaying = run(twoNotes(), [
      ended(1000),
      { type: "replay", sound: "cadence" },
      { type: "replay", sound: "question" },
    ]).session;
    // The cut-off cadence (playback 2) reports its end after the phrase
    // (playback 3) has started: still listening.
    const stale = reduceSession(replaying, {
      type: "playbackEnded",
      playbackId: 2,
      at: 2000,
    });
    expect(stale.session).toBe(replaying);
    expect(stale.effects).toEqual([]);
  });

  it("removes the last entry on erase", () => {
    const { session } = run(twoNotes(), [
      ended(1000),
      enter("3"),
      { type: "erase" },
    ]);
    expect(session.phase).toMatchObject({
      name: "answering",
      current: { entries: [] },
    });
  });

  it("does nothing on erase with nothing entered", () => {
    const answering = run(twoNotes(), [ended(1000)]).session;
    const erased = reduceSession(answering, { type: "erase" });
    expect(erased.session).toBe(answering);
    expect(erased.effects).toEqual([]);
  });

  it("ignores an answer that is not in the vocabulary", () => {
    const answering = run(twoNotes(), [ended(1000)]).session;
    const odd = reduceSession(answering, {
      type: "enter",
      // As if from unchecked input: the type system cannot see this.
      answer: String(8) as Degree,
      at: 2000,
    });
    expect(odd.session).toBe(answering);
    expect(odd.effects).toEqual([]);
  });

  it("checks the answer as soon as every note has one, stopping any replay", () => {
    const { session, effects } = run(twoNotes(), [
      ended(1000),
      enter("3", 1500),
      { type: "replay", sound: "question" },
      enter("5", 2600.4),
    ]);
    const expected: QuestionResult<string, Degree> = {
      index: 0,
      question: question(["3", "4"]),
      marks: [
        { asked: "3", given: "3", correct: true },
        { asked: "4", given: "5", correct: false },
      ],
      fullyCorrect: false,
      responseTimeMs: 1600, // rounded to whole milliseconds
      cadenceReplays: 0,
      questionReplays: 1,
    };
    expect(session.phase).toEqual({ name: "feedback", result: expected });
    expect(effects.slice(-2)).toEqual([
      { type: "stop" },
      { type: "record", result: expected },
    ]);
  });

  it("never gives a negative response time", () => {
    const { session } = run(twoNotes(), [
      ended(1000),
      enter("3", 900),
      enter("4", 900),
    ]);
    expect(session.phase).toMatchObject({ result: { responseTimeMs: 0 } });
  });

  it("ignores input beyond the phrase's length", () => {
    const feedback = run(twoNotes(), [
      ended(1000),
      enter("3"),
      enter("4"),
    ]).session;
    const extra = reduceSession(feedback, enter("5"));
    expect(extra.session).toBe(feedback);
    expect(extra.effects).toEqual([]);
  });
});

describe("marking ignores octave", () => {
  it("accepts 1 for the tonic an octave up", () => {
    // Level 1's range has the tonic at positions 0 and 7.
    const high = Array.from({ length: 50 }, (_, seed) =>
      makeQuestion("melody-major-1", seed),
    ).find(
      (candidate): candidate is MelodyQuestion =>
        candidate.exercise === "melody" && candidate.items[0]?.position === 7,
    );
    expect(high).toBeDefined();
    if (high === undefined) return;
    const { session } = run(
      startSession([high], ["1", "2", "3", "4", "5", "6", "7"]),
      [...START, ended(0), { type: "enter", answer: "1", at: 1 }],
    );
    expect(session.phase).toMatchObject({
      name: "feedback",
      result: { fullyCorrect: true },
    });
  });

  it("marks the same degree right in two different octaves of one phrase", () => {
    // A level 8 phrase with some degree in two octaves (such as 5 below the
    // tonic and 5 above it), answered with each note's degree.
    const phrase = Array.from({ length: 500 }, (_, seed) =>
      makeQuestion("melody-major-8", seed),
    ).find(
      (candidate): candidate is MelodyQuestion =>
        candidate.exercise === "melody" &&
        candidate.items.some((note) =>
          candidate.items.some(
            (other) =>
              other.degree.number === note.degree.number &&
              other.position !== note.position,
          ),
        ),
    );
    expect(phrase).toBeDefined();
    if (phrase === undefined) return;
    const { session } = run(
      startSession([phrase], ["1", "2", "3", "4", "5", "6", "7"]),
      [
        ...START,
        ended(0),
        ...phrase.answers.map((answer): SessionEvent<string> => ({
          type: "enter",
          answer,
          at: 1,
        })),
      ],
    );
    expect(session.phase).toMatchObject({
      name: "feedback",
      result: { fullyCorrect: true },
    });
  });
});

describe("feedback", () => {
  const atFeedback = (questions: Question<string, Degree>[]) =>
    run(startSession(questions, VOCABULARY), [
      ...START,
      ended(1000),
      enter("3"),
    ]).session;

  it("plays the cadence, the correct phrase or the given answer, uncounted", () => {
    const feedback = atFeedback([question(["3"])]);
    const { session, effects } = run(feedback, [
      { type: "hear", sound: "question" },
      { type: "hear", sound: "given" },
      { type: "hear", sound: "cadence" },
    ]);
    expect(effects).toEqual([
      { type: "play", sound: "question", playbackId: 2 },
      { type: "play", sound: "given", playbackId: 3 },
      { type: "play", sound: "cadence", playbackId: 4 },
    ]);
    expect(session.phase).toEqual(feedback.phase);
    expect(session.results).toEqual(feedback.results);
  });

  it("moves to the next question, playing its cadence and phrase", () => {
    const { session, effects } = run(
      atFeedback([question(["3"]), question(["5"])]),
      [{ type: "next" }],
    );
    expect(session.phase).toEqual({
      name: "listening",
      current: {
        index: 1,
        entries: [],
        cadenceReplays: 0,
        questionReplays: 0,
        heardAt: null,
      },
    });
    expect(effects).toEqual([
      { type: "play", sound: "cadence-then-question", playbackId: 2 },
    ]);
  });

  it("moves to the summary after the last question, stopping any sound", () => {
    const { session, effects } = run(atFeedback([question(["3"])]), [
      { type: "next" },
    ]);
    expect(session.phase).toMatchObject({
      name: "summary",
      summary: { questions: 1, fullyCorrect: 1, percentCorrect: 100 },
    });
    expect(effects).toEqual([{ type: "stop" }]);
  });
});

describe("events that do not fit the current phase", () => {
  // One of each event. The playback end names the current playback, so it is
  // ignored only where playback ends do not matter.
  function everyEvent(session: TestSession): TestEvent[] {
    return [
      { type: "start" },
      { type: "loaded" },
      { type: "loadFailed" },
      { type: "cancelLoad" },
      { type: "playbackEnded", playbackId: session.playbackId, at: 99_999 },
      { type: "replay", sound: "cadence" },
      { type: "replay", sound: "question" },
      { type: "enter", answer: "1", at: 99_999 },
      { type: "erase" },
      { type: "hear", sound: "cadence" },
      { type: "hear", sound: "question" },
      { type: "hear", sound: "given" },
      { type: "next" },
    ];
  }

  const questions = [question(["1", "2"])];
  const PHASES: ReadonlyArray<[string, TestStep[], readonly string[]]> = [
    ["ready", [], ["start"]],
    ["loading", [{ type: "start" }], ["loaded", "loadFailed", "cancelLoad"]],
    ["listening, first hearing", [...START], ["playbackEnded"]],
    [
      "listening to a replay",
      [...START, ended(0), enter("1"), { type: "replay", sound: "cadence" }],
      ["playbackEnded", "replay", "enter", "erase"],
    ],
    ["answering, nothing entered", [...START, ended(0)], ["replay", "enter"]],
    [
      "feedback",
      [...START, ended(0), enter("1"), enter("2")],
      ["hear", "next"],
    ],
    [
      "summary",
      [...START, ended(0), enter("1"), enter("2"), { type: "next" }],
      [],
    ],
  ];

  for (const [name, steps, fitting] of PHASES) {
    it(`are ignored, not thrown, in ${name}`, () => {
      const session = run(startSession(questions, VOCABULARY), steps).session;
      for (const event of everyEvent(session)) {
        const result = reduceSession(session, event);
        if (fitting.includes(event.type)) {
          expect(result.session, event.type).not.toBe(session);
        } else {
          expect(result.session, event.type).toBe(session);
          expect(result.effects, event.type).toEqual([]);
        }
      }
    });
  }
});
