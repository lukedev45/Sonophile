import { describe, expect, it } from "vitest";
import { createFakePlayer, type FakePlayer, type Player } from "@/audio";
import {
  DICTATION_BPM,
  dictationTimeline,
  levelById,
  type MelodyLevel,
  type Question,
  questionSeeds,
} from "@/exercises";
import {
  type GuestStore,
  type KeyValueStorage,
  openGuestStore,
} from "@/progress";
import {
  cadenceTimeline,
  elementAt,
  type MelodyNote,
  parseScaleDegree,
  pitchAtPosition,
  pitchOfDegreeNear,
} from "@/theory";
import {
  createExerciseController,
  dictationSession,
  type ExerciseController,
} from "./exercise-controller";
import { keyAction } from "./keyboard";

const SESSION_SEED = 2026;

// A guest store over a Map, standing in for localStorage.
function memoryStore(): GuestStore {
  const items = new Map<string, string>();
  const storage: KeyValueStorage = {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value);
    },
  };
  return openGuestStore(() => storage);
}

// Lets promise callbacks run: the player's, then the controller's.
function settle(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

type Harness = {
  controller: ExerciseController;
  player: FakePlayer;
  store: GuestStore;
  /** The time now() reports, in milliseconds. */
  clock: { now: number };
  /** The current playback ends, and the controller hears of it. */
  finish: () => Promise<void>;
  question: (index: number) => Question<MelodyNote, string>;
};

function melodyLevel(id: string): MelodyLevel {
  const level = levelById(id);
  if (level.exercise !== "melody") {
    throw new Error(`Expected ${id} to be a melody level`);
  }
  return level;
}

function harness(levelId = "melody-major-5", seed = SESSION_SEED): Harness {
  const player = createFakePlayer();
  const store = memoryStore();
  const clock = { now: 0 };
  let ids = 0;
  let sessionIds = 0;
  const controller = createExerciseController(melodyLevel(levelId), seed, {
    player,
    store,
    now: () => clock.now,
    today: () => new Date(Date.UTC(2026, 10, 25, 12, 0, 0)),
    newAttemptId: () => {
      ids += 1;
      return `00000000-0000-4000-8000-${String(ids).padStart(12, "0")}`;
    },
    newSessionId: () => {
      sessionIds += 1;
      return `11111111-1111-4111-8111-${String(sessionIds).padStart(12, "0")}`;
    },
  });
  return {
    controller,
    player,
    store,
    clock,
    finish: async () => {
      player.finish();
      await settle();
    },
    question: (index) => elementAt(controller.getSession().questions, index),
  };
}

function phase(controller: ExerciseController): string {
  return controller.getSession().phase.name;
}

// Sends what a key press would, as the page's keydown handler does.
function pressKey(controller: ExerciseController, key: string): boolean {
  const session = controller.getSession();
  const action = keyAction(
    { key, repeat: false, ctrlKey: false, metaKey: false, altKey: false },
    session.phase.name,
    session.vocabulary,
  );
  if (action === undefined) return false;
  controller.send(action);
  return true;
}

async function started(h: Harness): Promise<void> {
  h.controller.send({ type: "start" });
  await settle();
}

describe("dictationSession", () => {
  it("makes the level's questions from the session seed's question seeds", () => {
    const level = melodyLevel("melody-major-3");
    const session = dictationSession(level, SESSION_SEED);
    expect(session.questions.map((question) => question.seed)).toEqual(
      questionSeeds(SESSION_SEED, level.sessionLength),
    );
    expect(session.questions.every((q) => q.levelId === level.id)).toBe(true);
    expect(session.vocabulary).toEqual(["1", "2", "3", "4", "5", "6", "7"]);
    expect(session.phase).toEqual({ name: "ready", loadFailed: false });
  });

  it("uses the minor degree vocabulary for minor-key levels", () => {
    const level = melodyLevel("melody-minor-3");
    const session = dictationSession(level, SESSION_SEED);
    expect(session.vocabulary).toEqual(["1", "2", "b3", "4", "5", "b6", "b7"]);
  });
});

describe("a full session with the keyboard only", () => {
  it("plays ten questions, then shows the summary", async () => {
    const h = harness();
    // Enter or Space on the focused Start button.
    await started(h);
    expect(phase(h.controller)).toBe("listening");

    for (let index = 0; index < 10; index += 1) {
      const { answers } = h.question(index);
      // Answers are off during the first hearing.
      expect(pressKey(h.controller, "1")).toBe(true);
      expect(h.controller.getSession().phase).toMatchObject({
        name: "listening",
        current: { entries: [] },
      });
      await h.finish();
      expect(phase(h.controller)).toBe("answering");

      // Question 3 gets its first note wrong, then fixed with Backspace.
      if (index === 2) {
        pressKey(h.controller, answers[0] === "7" ? "6" : "7");
        expect(pressKey(h.controller, "Backspace")).toBe(true);
      }
      // Question 5 is answered wrong on purpose.
      const given =
        index === 4 ? answers.map((a) => (a === "1" ? "2" : "1")) : answers;
      for (const answer of given) pressKey(h.controller, answer);
      expect(phase(h.controller)).toBe("feedback");
      // Enter or Space on the focused Next question button.
      h.controller.send({ type: "next" });
    }

    const { phase: end } = h.controller.getSession();
    expect(end.name).toBe("summary");
    if (end.name !== "summary") return;
    expect(end.summary).toMatchObject({
      questions: 10,
      fullyCorrect: 9,
      itemsTotal: 30,
      itemsCorrect: 27,
      percentCorrect: 90,
    });
    expect(h.store.attempts()).toHaveLength(10);
  });

  it("completes a minor-key session using number keys 1 to 7 and stores ASCII degrees", async () => {
    const h = harness("melody-minor-5");
    await started(h);
    for (let index = 0; index < 10; index += 1) {
      await h.finish();
      for (const answer of h.question(index).answers) {
        const numberKey = String(parseScaleDegree(answer).number);
        expect(pressKey(h.controller, numberKey)).toBe(true);
      }
      expect(phase(h.controller)).toBe("feedback");
      h.controller.send({ type: "next" });
    }
    expect(h.controller.getSession().phase).toMatchObject({
      name: "summary",
      summary: { questions: 10, fullyCorrect: 10, percentCorrect: 100 },
    });
    const saved = h.store.attempts();
    expect(saved).toHaveLength(10);
    expect(
      saved.some((attempt) =>
        attempt.items.some((item) => item.given.startsWith("b")),
      ),
    ).toBe(true);
  });
});

describe("sounds", () => {
  it("plays the cadence, a beat's gap, then the phrase, at the dictation tempo", async () => {
    const h = harness();
    await started(h);
    expect(h.player.played).toHaveLength(1);
    expect(h.player.played[0]).toEqual({
      timeline: dictationTimeline("cadence-then-question", h.question(0), []),
      bpm: DICTATION_BPM,
    });
  });

  it("replays the cadence or the phrase on request", async () => {
    const h = harness();
    await started(h);
    await h.finish();
    pressKey(h.controller, "c");
    pressKey(h.controller, "r");
    const [, cadence, phrase] = h.player.played;
    expect(cadence?.timeline).toEqual(cadenceTimeline(h.question(0).key));
    expect(phrase?.timeline).toEqual(
      dictationTimeline("question", h.question(0), []),
    );
  });

  // The cadence's play() ends when the phrase replaces it; the engine must
  // ignore that, or answers would count as heard before the phrase ended.
  it("ignores the end of a sound that a newer one replaced", async () => {
    const h = harness();
    await started(h);
    await h.finish();
    pressKey(h.controller, "c");
    pressKey(h.controller, "r");
    await settle();
    expect(phase(h.controller)).toBe("listening");
    await h.finish();
    expect(phase(h.controller)).toBe("answering");
  });

  // Each tap is one play(), which cuts off the one before (the player's
  // contract, tested in src/audio). Every tap counts, and only the newest
  // sound's end switches answers back on.
  it("handles Replay tapped again and again", async () => {
    const h = harness();
    await started(h);
    await h.finish();
    for (let tap = 0; tap < 5; tap += 1) {
      h.controller.send({ type: "replay", sound: "question" });
    }
    await settle();
    expect(h.player.played).toHaveLength(6);
    expect(h.player.getState()).toBe("playing");
    expect(h.controller.getSession().phase).toMatchObject({
      name: "listening",
      current: { questionReplays: 5 },
    });
    await h.finish();
    expect(phase(h.controller)).toBe("answering");
  });

  it("stops any replay when the last note is answered", async () => {
    const h = harness();
    await started(h);
    await h.finish();
    pressKey(h.controller, "r");
    const stops = h.player.stops;
    for (const answer of h.question(0).answers) pressKey(h.controller, answer);
    expect(h.player.stops).toBe(stops + 1);
    expect(h.player.getState()).toBe("ready");
  });

  it("plays the correct phrase, the cadence and my answer in feedback", async () => {
    const h = harness();
    await started(h);
    await h.finish();
    for (const answer of h.question(0).answers) pressKey(h.controller, answer);
    pressKey(h.controller, "r");
    pressKey(h.controller, "c");
    pressKey(h.controller, "m");
    expect(h.player.played.slice(-3).map((p) => p.timeline)).toEqual([
      dictationTimeline("question", h.question(0), []),
      cadenceTimeline(h.question(0).key),
      dictationTimeline("given", h.question(0), h.question(0).answers),
    ]);
  });

  // Level 8 reaches below the tonic. Answering 1 to every note must play
  // each 1 as the tonic nearest the note: the upper tonic (position 7) for
  // notes from position 4 up, the lower one (position 0) otherwise.
  it("plays my answer in the octave nearest each asked note", async () => {
    // The first session seed whose first question has notes on both sides.
    const level = melodyLevel("melody-major-8");
    let seed = 0;
    const bothSides = (question: Question<MelodyNote, string> | undefined) =>
      question !== undefined &&
      question.items.some((note) => note.position >= 4) &&
      question.items.some((note) => note.position < 4);
    while (!bothSides(dictationSession(level, seed).questions[0])) seed += 1;

    const h = harness(level.id, seed);
    await started(h);
    await h.finish();
    const question = h.question(0);
    question.items.forEach(() => pressKey(h.controller, "1"));
    h.controller.send({ type: "hear", sound: "given" });

    const played = h.player.played.at(-1);
    expect(played?.bpm).toBe(DICTATION_BPM);
    expect(played?.timeline.map((event) => event.pitches)).toEqual(
      question.items.map((note) => [
        pitchAtPosition(question.key, note.position >= 4 ? 7 : 0),
      ]),
    );
  });

  it("plays my answer in minor keys with altered degrees in the nearest octave", async () => {
    const h = harness("melody-minor-8", SESSION_SEED);
    await started(h);
    await h.finish();
    const question = h.question(0);
    // Enter b3, b6, b7, b3, b6 using keys 3, 6, 7, 3, 6.
    const keys = ["3", "6", "7", "3", "6"];
    const given = ["b3", "b6", "b7", "b3", "b6"];
    for (const key of keys) pressKey(h.controller, key);
    h.controller.send({ type: "hear", sound: "given" });

    const played = h.player.played.at(-1);
    expect(played?.bpm).toBe(DICTATION_BPM);
    expect(played?.timeline.map((event) => event.pitches)).toEqual(
      question.items.map((note, index) => [
        pitchOfDegreeNear(
          question.key,
          parseScaleDegree(elementAt(given, index)),
          note.position,
        ),
      ]),
    );
  });
});

describe("stored attempts", () => {
  it("record the replay counts and the response time", async () => {
    const h = harness();
    await started(h);
    h.clock.now = 4000;
    await h.finish(); // The first hearing ends: the response time starts.

    h.clock.now = 5000;
    pressKey(h.controller, "c");
    await h.finish();
    pressKey(h.controller, "c");
    h.clock.now = 9000;
    await h.finish();
    pressKey(h.controller, "r");
    const [first, second, third] = h.question(0).answers;
    pressKey(h.controller, first ?? "");
    h.clock.now = 9500;
    pressKey(h.controller, second ?? "");
    h.clock.now = 11250;
    pressKey(h.controller, third ?? "");

    const question = h.question(0);
    expect(h.store.attempts()).toEqual([
      expect.objectContaining({
        id: "00000000-0000-4000-8000-000000000001",
        sessionId: "11111111-1111-4111-8111-000000000001",
        exercise: "melody",
        levelId: "melody-major-5",
        seed: question.seed,
        generatorVersion: question.generatorVersion,
        instrument: h.player.instrument,
        fullyCorrect: true,
        responseTimeMs: 7250,
        cadenceReplays: 2,
        questionReplays: 1,
        answeredAt: "2026-11-25T12:00:00.000Z",
      }),
    ]);
  });

  it("are saved one per question, in order, with one sessionId per session and a fresh one on Again", async () => {
    const h = harness();
    await started(h);
    for (let index = 0; index < 3; index += 1) {
      await h.finish();
      for (const answer of h.question(index).answers) {
        pressKey(h.controller, answer);
      }
      h.controller.send({ type: "next" });
    }
    const firstSession = h.store.attempts();
    expect(firstSession.map((attempt) => attempt.seed)).toEqual(
      [0, 1, 2].map((index) => h.question(index).seed),
    );
    expect(firstSession.map((attempt) => attempt.sessionId)).toEqual([
      "11111111-1111-4111-8111-000000000001",
      "11111111-1111-4111-8111-000000000001",
      "11111111-1111-4111-8111-000000000001",
    ]);

    // Again starts a new session with a new sessionId.
    h.controller.restart(SESSION_SEED + 1);
    await settle();
    await h.finish();
    for (const answer of h.question(0).answers) {
      pressKey(h.controller, answer);
    }
    const saved = h.store.attempts();
    expect(saved).toHaveLength(4);
    expect(saved[3]?.sessionId).toBe("11111111-1111-4111-8111-000000000002");
  });
});

// A controller over a player that is not a FakePlayer.
function controllerWith(
  player: Player,
  extra: Partial<{ isVisible: () => boolean }> = {},
): ExerciseController {
  return createExerciseController(melodyLevel("melody-major-1"), SESSION_SEED, {
    player,
    store: memoryStore(),
    now: () => 0,
    today: () => new Date(0),
    newAttemptId: () => "00000000-0000-4000-8000-000000000000",
    newSessionId: () => "11111111-1111-4111-8111-000000000000",
    ...extra,
  });
}

describe("loading", () => {
  it("goes back to the start, marked as failed, if the piano cannot load; Start tries again", async () => {
    const fake = createFakePlayer();
    let fail = true;
    const controller = controllerWith({
      ...fake,
      load: () => (fail ? Promise.reject(new Error("offline")) : fake.load()),
    });
    controller.send({ type: "start" });
    expect(phase(controller)).toBe("loading");
    await settle();
    expect(controller.getSession().phase).toEqual({
      name: "ready",
      loadFailed: true,
    });

    fail = false;
    controller.send({ type: "start" });
    await settle();
    expect(phase(controller)).toBe("listening");
  });

  it("plays nothing until the samples have loaded, showing the loading phase", async () => {
    const fake = createFakePlayer();
    let samplesLoaded = () => {};
    const controller = controllerWith({
      ...fake,
      load: () =>
        new Promise<void>((resolve) => {
          samplesLoaded = resolve;
        }),
    });
    controller.send({ type: "start" });
    await settle();
    expect(phase(controller)).toBe("loading");
    expect(fake.played).toHaveLength(0);

    samplesLoaded();
    await settle();
    expect(phase(controller)).toBe("listening");
    expect(fake.played).toHaveLength(1);
  });

  // iPhone Safari only lets audio start inside the tap, so loading must
  // begin before send() returns, not in a later callback.
  it("starts loading inside the Start tap", () => {
    const fake = createFakePlayer();
    let loads = 0;
    const controller = controllerWith({
      ...fake,
      load: () => {
        loads += 1;
        return fake.load();
      },
    });
    controller.send({ type: "start" });
    expect(loads).toBe(1);
  });

  it("does not play when disposed before loading finishes (unmount during load)", async () => {
    const fake = createFakePlayer();
    let finishLoad = () => {};
    const controller = controllerWith({
      ...fake,
      load: () =>
        new Promise<void>((resolve) => {
          finishLoad = resolve;
        }),
    });
    controller.send({ type: "start" });
    expect(phase(controller)).toBe("loading");

    controller.dispose();
    finishLoad();
    await settle();
    expect(fake.played).toHaveLength(0);
    expect(fake.stops).toBe(1);
  });

  it("returns cleanly to ready and does not play when the page is hidden during load", async () => {
    const fake = createFakePlayer();
    let finishLoad = () => {};
    const controller = controllerWith({
      ...fake,
      load: () =>
        new Promise<void>((resolve) => {
          finishLoad = resolve;
        }),
    });
    controller.send({ type: "start" });
    expect(phase(controller)).toBe("loading");

    controller.cancelOnLeave();
    expect(controller.getSession().phase).toEqual({
      name: "ready",
      loadFailed: false,
    });
    finishLoad();
    await settle();
    expect(fake.played).toHaveLength(0);
  });

  it("does not start playing if the page is already hidden when load finishes", async () => {
    const fake = createFakePlayer();
    let visible = true;
    let finishLoad = () => {};
    const controller = controllerWith(
      {
        ...fake,
        load: () =>
          new Promise<void>((resolve) => {
            finishLoad = resolve;
          }),
      },
      { isVisible: () => visible },
    );
    controller.send({ type: "start" });
    visible = false;
    finishLoad();
    await settle();
    expect(fake.played).toHaveLength(0);
    expect(controller.getSession().phase).toEqual({
      name: "ready",
      loadFailed: false,
    });
  });

  it("stops playback when the page is hidden mid-question", async () => {
    const h = harness();
    await started(h);
    expect(phase(h.controller)).toBe("listening");
    h.controller.cancelOnLeave();
    await settle();
    expect(h.player.stops).toBe(1);
    expect(phase(h.controller)).toBe("answering");
  });
});

describe("again", () => {
  it("starts a new session at the same level with new questions", async () => {
    const h = harness();
    await started(h);
    const before = h.controller.getSession().questions;
    h.controller.restart(SESSION_SEED + 1);
    await settle();
    const after = h.controller.getSession();
    expect(after.phase.name).toBe("listening");
    expect(after.results).toEqual([]);
    expect(after.questions.map((q) => q.levelId)).toEqual(
      before.map((q) => q.levelId),
    );
    expect(after.questions[0]?.seed).not.toBe(before[0]?.seed);
  });

  // The old session's playback is cut off by the new one's; its end must
  // not count as the new session's first hearing ending.
  it("ignores sounds from the session it replaced", async () => {
    const h = harness();
    await started(h);
    h.controller.restart(SESSION_SEED + 1);
    await settle();
    expect(h.controller.getSession().phase).toMatchObject({
      name: "listening",
      current: { heardAt: null },
    });
  });
});

describe("subscribers", () => {
  it("hear about every change, and not about ignored events", async () => {
    const h = harness();
    let calls = 0;
    const unsubscribe = h.controller.subscribe(() => {
      calls += 1;
    });
    h.controller.send({ type: "next" }); // Ignored before the start.
    expect(calls).toBe(0);
    h.controller.send({ type: "start" });
    expect(calls).toBe(1);
    await settle(); // Loaded: the first question starts.
    expect(calls).toBe(2);
    unsubscribe();
    await h.finish();
    expect(calls).toBe(2);
  });

  it("keeps the same session object until something changes", () => {
    const h = harness();
    const session = h.controller.getSession();
    h.controller.send({ type: "erase" });
    expect(h.controller.getSession()).toBe(session);
  });
});
