import { describe, expect, it } from "vitest";
import { DEFAULT_INSTRUMENT } from "@/audio";
import {
  degreeAnswers,
  harmonyAnswers,
  type HarmonyQuestion,
  levelById,
  makeQuestion,
  type MelodyQuestion,
  questionSeeds,
  reduceSession,
  type Session,
  type SessionEvent,
  startSession,
} from "@/exercises";
import type { Chord, MelodyNote } from "@/theory";
import { dictationAttempt } from "./dictation-attempt";
import {
  ATTEMPT_IDS,
  exampleAttempt,
  exampleHarmonyAttempt,
  exampleV1Attempt,
  SESSION_IDS,
} from "./example-attempt.testutil";
import { createFakeStorage, type FakeStorage } from "./fake-storage.testutil";
import {
  GUEST_PROGRESS_KEY,
  openGuestStore,
  UNREADABLE_PROGRESS_KEY,
} from "./guest-store";
import { harmonyAttempt } from "./harmony-attempt";
import type { Attempt } from "./schema";

type DictationSession = Session<MelodyNote, string>;
type HarmonySession = Session<Chord, string>;

const [ID_A, ID_B, ID_C, ID_D] = ATTEMPT_IDS;

function attempt(id: string): Attempt {
  return exampleAttempt(id);
}

function harmony(id: string): Attempt {
  return exampleHarmonyAttempt(id);
}

function stored(progress: unknown): string {
  return JSON.stringify(progress);
}

function storeOn(storage: FakeStorage) {
  return openGuestStore(() => storage);
}

/**
 * Plays a whole dictation session at level 4 through the engine, as the
 * practice page will, saving each attempt its record effects ask for. Every
 * third question's last note is answered wrong, and the second question has
 * replays, so the attempts differ in what they hold.
 */
function playSession(save: (attempt: Attempt) => void): Attempt[] {
  const questions: MelodyQuestion[] = questionSeeds(2026, 10).map((seed) => {
    const question = makeQuestion("melody-major-4", seed);
    if (question.exercise !== "melody") {
      throw new Error("Expected melody question");
    }
    return question;
  });
  let session: DictationSession = startSession(
    questions,
    degreeAnswers("major"),
  );
  const attempts: Attempt[] = [];
  let clock = 0;

  const send = (event: SessionEvent<string>) => {
    const step = reduceSession(session, event);
    session = step.session;
    for (const effect of step.effects) {
      if (effect.type !== "record") continue;
      const made = dictationAttempt(effect.result, {
        id: `00000000-0000-4000-8000-${String(attempts.length).padStart(12, "0")}`,
        sessionId: SESSION_IDS[0],
        instrument: DEFAULT_INSTRUMENT,
        answeredAt: new Date(Date.UTC(2026, 10, 25, 9, 0, attempts.length)),
      });
      attempts.push(made);
      save(made);
    }
  };
  const ended = () => {
    clock += 1500;
    send({ type: "playbackEnded", playbackId: session.playbackId, at: clock });
  };

  send({ type: "start" });
  send({ type: "loaded" });
  questions.forEach((question, index) => {
    ended();
    if (index === 1) {
      send({ type: "replay", sound: "cadence" });
      ended();
      send({ type: "replay", sound: "question" });
      ended();
    }
    question.answers.forEach((answer, position) => {
      clock += 700;
      const last = position === question.answers.length - 1;
      const given =
        last && index % 3 === 0 ? (answer === "1" ? "2" : "1") : answer;
      send({ type: "enter", answer: given, at: clock });
    });
    send({ type: "next" });
  });
  expect(session.phase.name).toBe("summary");
  return attempts;
}

function playHarmonySession(save: (attempt: Attempt) => void): Attempt[] {
  const level = levelById("harmony-major-5");
  if (level.exercise !== "harmony") {
    throw new Error("Expected harmony level");
  }
  const questions: HarmonyQuestion[] = questionSeeds(2027, 10).map((seed) => {
    const question = makeQuestion(level.id, seed);
    if (question.exercise !== "harmony") {
      throw new Error("Expected harmony question");
    }
    return question;
  });
  let session: HarmonySession = startSession(questions, harmonyAnswers(level));
  const attempts: Attempt[] = [];
  let clock = 0;

  const send = (event: SessionEvent<string>) => {
    const step = reduceSession(session, event);
    session = step.session;
    for (const effect of step.effects) {
      if (effect.type !== "record") continue;
      const made = harmonyAttempt(effect.result, {
        id: `00000000-0000-4000-8000-${String(attempts.length + 100).padStart(12, "0")}`,
        sessionId: SESSION_IDS[1],
        instrument: DEFAULT_INSTRUMENT,
        answeredAt: new Date(Date.UTC(2026, 10, 30, 14, 0, attempts.length)),
      });
      attempts.push(made);
      save(made);
    }
  };
  const ended = () => {
    clock += 1500;
    send({ type: "playbackEnded", playbackId: session.playbackId, at: clock });
  };

  send({ type: "start" });
  send({ type: "loaded" });
  questions.forEach((question) => {
    ended();
    question.answers.forEach((answer) => {
      clock += 700;
      send({ type: "enter", answer, at: clock });
    });
    send({ type: "next" });
  });
  expect(session.phase.name).toBe("summary");
  return attempts;
}

describe("the guest store's format", () => {
  // The exact text stored, so a change to the format cannot go unnoticed:
  // Phase 4 reads it to upload a guest's progress.
  it("stores version 2 under one key, as this exact text", () => {
    const storage = createFakeStorage();
    const store = storeOn(storage);
    store.save(attempt(ID_A));
    store.save(harmony(ID_B));
    expect(GUEST_PROGRESS_KEY).toBe("sonophile.guest");
    expect([...storage.items.keys()]).toEqual([GUEST_PROGRESS_KEY]);
    expect(storage.items.get(GUEST_PROGRESS_KEY)).toBe(
      '{"schemaVersion":2,"attempts":[{' +
        `"id":"${ID_A}","sessionId":"${SESSION_IDS[0]}","exercise":"melody",` +
        '"levelId":"melody-major-5","seed":123456,"generatorVersion":1,' +
        '"key":"D major","instrument":"piano","fullyCorrect":false,' +
        '"responseTimeMs":4210,"cadenceReplays":1,"questionReplays":2,' +
        '"answeredAt":"2026-11-25T09:30:00.000Z","items":[' +
        '{"position":0,"asked":{"degree":"3","scalePosition":2},"given":"3","correct":true},' +
        '{"position":1,"asked":{"degree":"2","scalePosition":1},"given":"3","correct":false},' +
        '{"position":2,"asked":{"degree":"1","scalePosition":0},"given":"1","correct":true}' +
        "]},{" +
        `"id":"${ID_B}","sessionId":"${SESSION_IDS[1]}","exercise":"harmony",` +
        '"levelId":"harmony-major-5","seed":7890,"generatorVersion":1,' +
        '"key":"G major","instrument":"piano","fullyCorrect":false,' +
        '"responseTimeMs":5340,"cadenceReplays":0,"questionReplays":1,' +
        '"answeredAt":"2026-11-30T14:15:00.000Z","items":[' +
        '{"position":0,"asked":{"numeral":"I"},"given":"I","correct":true},' +
        '{"position":1,"asked":{"numeral":"IV"},"given":"V","correct":false},' +
        '{"position":2,"asked":{"numeral":"V"},"given":"V","correct":true}' +
        "]}]}",
    );
  });

  it("keeps attempts in the order they were saved", () => {
    const storage = createFakeStorage();
    const store = storeOn(storage);
    store.save(attempt(ID_B));
    store.save(harmony(ID_A));
    expect(store.attempts().map((saved) => saved.id)).toEqual([ID_B, ID_A]);
  });

  it("starts empty", () => {
    const storage = createFakeStorage();
    expect(storeOn(storage).attempts()).toEqual([]);
    expect(storage.writes).toEqual([]);
  });
});

describe("round trip", () => {
  it("returns melody and harmony sessions' attempts unchanged, after a reload", () => {
    const storage = createFakeStorage();
    const playedMelody = playSession(storeOn(storage).save);
    const playedHarmony = playHarmonySession(storeOn(storage).save);

    expect(playedMelody).toHaveLength(10);
    expect(playedMelody.filter((made) => made.fullyCorrect)).toHaveLength(6);
    expect(playedMelody[1]).toMatchObject({
      cadenceReplays: 1,
      questionReplays: 1,
    });
    expect(playedHarmony).toHaveLength(10);
    // A new store on the same storage is what a reload sees.
    expect(storeOn(storage).attempts()).toEqual([
      ...playedMelody,
      ...playedHarmony,
    ]);
  });

  it("adds to attempts already stored at version 2", () => {
    const storage = createFakeStorage({
      [GUEST_PROGRESS_KEY]: stored({
        schemaVersion: 2,
        attempts: [attempt(ID_A)],
      }),
    });
    storeOn(storage).save(harmony(ID_B));
    expect(storeOn(storage).attempts()).toEqual([attempt(ID_A), harmony(ID_B)]);
  });

  // Each save reads storage again, so a second tab's attempts are kept.
  it("keeps the attempts of two tabs open at once", () => {
    const storage = createFakeStorage();
    const first = storeOn(storage);
    const second = storeOn(storage);
    first.save(attempt(ID_A));
    second.save(harmony(ID_B));
    first.save(attempt(ID_C));
    expect(first.attempts().map((saved) => saved.id)).toEqual([
      ID_A,
      ID_B,
      ID_C,
    ]);
  });
});

describe("migrating older data (version 1 -> version 2)", () => {
  it("reads version 1 attempts as migrated version 2 without writing", () => {
    const v1 = stored({
      schemaVersion: 1,
      attempts: [exampleV1Attempt(ID_A)],
    });
    const storage = createFakeStorage({ [GUEST_PROGRESS_KEY]: v1 });
    expect(storeOn(storage).attempts()).toEqual([exampleAttempt(ID_A, null)]);
    // Reading alone never writes.
    expect(storage.writes).toEqual([]);
    expect(storage.items.get(GUEST_PROGRESS_KEY)).toBe(v1);
  });

  it("rewrites migrated version 1 data at version 2 alongside the new attempt on save", () => {
    const v1 = stored({
      schemaVersion: 1,
      attempts: [exampleV1Attempt(ID_A)],
    });
    const storage = createFakeStorage({ [GUEST_PROGRESS_KEY]: v1 });
    storeOn(storage).save(harmony(ID_B));

    expect(storage.items.has(UNREADABLE_PROGRESS_KEY)).toBe(false);
    expect(JSON.parse(storage.items.get(GUEST_PROGRESS_KEY) ?? "null")).toEqual(
      {
        schemaVersion: 2,
        attempts: [exampleAttempt(ID_A, null), harmony(ID_B)],
      },
    );
    expect(storeOn(storage).attempts()).toEqual([
      exampleAttempt(ID_A, null),
      harmony(ID_B),
    ]);
  });
});

describe("unreadable data", () => {
  it.each([
    ["text that is not JSON", "{oops"],
    ["JSON of the wrong shape", stored([1, 2, 3])],
    ["no schema version", stored({ attempts: [attempt(ID_A)] })],
    ["an older version with no migration", stored({ schemaVersion: 0 })],
    [
      "a version 2 attempt that fails validation",
      stored({ schemaVersion: 2, attempts: [{ ...attempt(ID_A), seed: -1 }] }),
    ],
    [
      "unreadable version 1 data (unknown field)",
      stored({
        schemaVersion: 1,
        attempts: [{ ...exampleV1Attempt(ID_A), extra: true }],
      }),
    ],
    [
      "unreadable version 1 data (corrupt attempt)",
      stored({
        schemaVersion: 1,
        attempts: [{ ...exampleV1Attempt(ID_A), phraseReplays: -1 }],
      }),
    ],
  ])("treats %s as an empty store", (_, raw) => {
    const storage = createFakeStorage({ [GUEST_PROGRESS_KEY]: raw });
    expect(() => storeOn(storage).attempts()).not.toThrow();
    expect(storeOn(storage).attempts()).toEqual([]);
    // Reading alone changes nothing.
    expect(storage.writes).toEqual([]);
  });

  it("backs up unreadable version 1 data before starting afresh at version 2", () => {
    const badV1 = stored({
      schemaVersion: 1,
      attempts: [{ ...exampleV1Attempt(ID_A), key: "bad key" }],
    });
    const storage = createFakeStorage({ [GUEST_PROGRESS_KEY]: badV1 });
    storeOn(storage).save(harmony(ID_B));

    expect(storage.items.get(UNREADABLE_PROGRESS_KEY)).toBe(badV1);
    expect(storage.writes).toEqual([
      UNREADABLE_PROGRESS_KEY,
      GUEST_PROGRESS_KEY,
    ]);
    expect(storeOn(storage).attempts()).toEqual([harmony(ID_B)]);
  });

  it("keeps the bad value under a backup key, then starts afresh", () => {
    const storage = createFakeStorage({ [GUEST_PROGRESS_KEY]: "{oops" });
    const store = storeOn(storage);
    store.save(attempt(ID_A));

    expect(UNREADABLE_PROGRESS_KEY).toBe("sonophile.guest.unreadable");
    expect(storage.items.get(UNREADABLE_PROGRESS_KEY)).toBe("{oops");
    expect(storage.writes).toEqual([
      UNREADABLE_PROGRESS_KEY,
      GUEST_PROGRESS_KEY,
    ]);
    expect(storeOn(storage).attempts()).toEqual([attempt(ID_A)]);

    // Once the store is readable again, the backup is left alone.
    store.save(attempt(ID_B));
    expect(storage.items.get(UNREADABLE_PROGRESS_KEY)).toBe("{oops");
    expect(storeOn(storage).attempts()).toEqual([attempt(ID_A), attempt(ID_B)]);
  });

  it("leaves the bad value in place if the backup cannot be written", () => {
    const storage = createFakeStorage({ [GUEST_PROGRESS_KEY]: "{oops" });
    storage.writesFail = (key) => key === UNREADABLE_PROGRESS_KEY;
    const store = storeOn(storage);
    store.save(attempt(ID_A));

    expect(storage.items.get(GUEST_PROGRESS_KEY)).toBe("{oops");
    expect(storage.items.has(UNREADABLE_PROGRESS_KEY)).toBe(false);
    expect(store.attempts()).toEqual([attempt(ID_A)]);
  });
});

describe("storage that fails", () => {
  it("carries a whole session on in memory when reads throw", () => {
    const storage = createFakeStorage({
      [GUEST_PROGRESS_KEY]: stored({
        schemaVersion: 2,
        attempts: [attempt(ID_A)],
      }),
    });
    storage.readsFail = true;
    const store = storeOn(storage);
    const played = playSession(store.save);

    expect(store.attempts()).toEqual(played);
    // Nothing is written: what is stored could not be read, so writing
    // could overwrite it.
    expect(storage.writes).toEqual([]);
    storage.readsFail = false;
    expect(storeOn(storage).attempts()).toEqual([attempt(ID_A)]);
  });

  it("carries a whole session on in memory when writes throw", () => {
    const storage = createFakeStorage();
    storage.writesFail = () => true;
    const store = storeOn(storage);
    const played = playSession(store.save);

    expect(store.attempts()).toEqual(played);
    expect(storage.items.size).toBe(0);
  });

  it("carries on when even reaching storage throws", () => {
    const store = openGuestStore(() => {
      throw new DOMException("The operation is insecure.", "SecurityError");
    });
    expect(store.attempts()).toEqual([]);
    expect(() => store.save(attempt(ID_A))).not.toThrow();
    expect(store.attempts()).toEqual([attempt(ID_A)]);
  });

  it("saves attempts kept in memory with the next one that fits", () => {
    const storage = createFakeStorage();
    const store = storeOn(storage);
    store.save(attempt(ID_A));
    storage.writesFail = () => true;
    store.save(attempt(ID_B));
    store.save(attempt(ID_C));

    expect(storeOn(storage).attempts()).toEqual([attempt(ID_A)]);
    expect(store.attempts()).toEqual([
      attempt(ID_A),
      attempt(ID_B),
      attempt(ID_C),
    ]);

    storage.writesFail = () => false;
    store.save(attempt(ID_D));
    expect(storeOn(storage).attempts()).toEqual([
      attempt(ID_A),
      attempt(ID_B),
      attempt(ID_C),
      attempt(ID_D),
    ]);
    // Saved now, so not also listed from memory.
    expect(store.attempts()).toHaveLength(4);
  });
});

describe("a newer schema version", () => {
  const NEWER = stored({ schemaVersion: 3, attempts: [], streak: 3 });

  it("is left alone, never overwritten or backed up", () => {
    const storage = createFakeStorage({ [GUEST_PROGRESS_KEY]: NEWER });
    const store = storeOn(storage);
    store.save(attempt(ID_A));
    store.save(harmony(ID_B));

    expect(storage.items.get(GUEST_PROGRESS_KEY)).toBe(NEWER);
    expect(storage.writes).toEqual([]);
    // This session's attempts are still there, in memory.
    expect(store.attempts()).toEqual([attempt(ID_A), harmony(ID_B)]);
  });
});
