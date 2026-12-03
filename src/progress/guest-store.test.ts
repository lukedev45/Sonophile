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
  exampleV23Attempt,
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

const [ID_A, ID_B, ID_C] = ATTEMPT_IDS;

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

describe("the guest store's format (version 4)", () => {
  it("stores version 4 under one key with dailyGoal, attempts, pendingUploads and declinedImportIds", () => {
    const storage = createFakeStorage();
    const store = storeOn(storage);
    store.save(attempt(ID_A));
    store.save(harmony(ID_B));
    expect(GUEST_PROGRESS_KEY).toBe("sonophile.guest");
    expect([...storage.items.keys()]).toEqual([GUEST_PROGRESS_KEY]);
    expect(JSON.parse(storage.items.get(GUEST_PROGRESS_KEY) ?? "null")).toEqual(
      {
        schemaVersion: 4,
        dailyGoal: 1,
        attempts: [attempt(ID_A), harmony(ID_B)],
        pendingUploads: [],
        declinedImportIds: [],
      },
    );
  });

  it("defaults dailyGoal to 1, persists updates, and keeps updates in memory if writes fail", () => {
    const storage = createFakeStorage();
    const store = storeOn(storage);
    expect(store.dailyGoal()).toBe(1);

    store.setDailyGoal(3);
    expect(store.dailyGoal()).toBe(3);
    expect(storeOn(storage).dailyGoal()).toBe(3);

    storage.writesFail = () => true;
    store.setDailyGoal(2);
    expect(store.dailyGoal()).toBe(2);
    storage.writesFail = () => false;
    store.setDailyGoal(2);
    expect(storeOn(storage).dailyGoal()).toBe(2);
  });

  it("keeps attempts in the order they were saved and starts empty", () => {
    const storage = createFakeStorage();
    const store = storeOn(storage);
    expect(store.attempts()).toEqual([]);
    expect(store.pendingUploads()).toEqual([]);
    expect(store.importableAttempts()).toEqual([]);
    expect(storage.writes).toEqual([]);

    store.save(attempt(ID_B));
    store.save(harmony(ID_A));
    expect(store.attempts().map((saved) => saved.id)).toEqual([ID_B, ID_A]);
  });
});

describe("round trip", () => {
  it("returns melody and harmony sessions' attempts unchanged, after a reload", () => {
    const storage = createFakeStorage();
    const playedMelody = playSession(storeOn(storage).save);
    const playedHarmony = playHarmonySession(storeOn(storage).save);

    expect(playedMelody).toHaveLength(10);
    expect(playedHarmony).toHaveLength(10);
    expect(storeOn(storage).attempts()).toEqual([
      ...playedMelody,
      ...playedHarmony,
    ]);
  });

  it("adds to attempts already stored at version 2 and upgrades to version 4", () => {
    const storage = createFakeStorage({
      [GUEST_PROGRESS_KEY]: stored({
        schemaVersion: 2,
        attempts: [exampleV23Attempt(ID_A)],
      }),
    });
    storeOn(storage).save(harmony(ID_B));
    expect(JSON.parse(storage.items.get(GUEST_PROGRESS_KEY) ?? "null")).toEqual(
      {
        schemaVersion: 4,
        dailyGoal: 1,
        attempts: [
          exampleAttempt(ID_A, undefined, {
            sessionKind: "level",
            timeZone: null,
          }),
          harmony(ID_B),
        ],
        pendingUploads: [],
        declinedImportIds: [],
      },
    );
  });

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

describe("pendingUploads outbox and guest import tracking", () => {
  it("queues and removes signed-in pending uploads without mixing them into guest attempts", () => {
    const storage = createFakeStorage();
    const store = storeOn(storage);

    store.save(attempt(ID_A));
    store.enqueuePending(harmony(ID_B));
    store.enqueuePending(attempt(ID_C));

    expect(store.attempts().map((a) => a.id)).toEqual([ID_A]);
    expect(store.pendingUploads().map((a) => a.id)).toEqual([ID_B, ID_C]);

    // Removing empty id list is a no-op.
    store.removePending([]);
    expect(store.pendingUploads().map((a) => a.id)).toEqual([ID_B, ID_C]);

    store.removePending([ID_B]);
    expect(store.pendingUploads().map((a) => a.id)).toEqual([ID_C]);
    expect(
      storeOn(storage)
        .pendingUploads()
        .map((a) => a.id),
    ).toEqual([ID_C]);
  });

  it("tracks declined guest imports once per set while prompting for newly practised attempts", () => {
    const storage = createFakeStorage();
    const store = storeOn(storage);

    store.save(attempt(ID_A));
    store.save(harmony(ID_B));
    expect(store.importableAttempts().map((a) => a.id)).toEqual([ID_A, ID_B]);

    // Declining empty list is a no-op.
    store.declineGuestImport([]);
    expect(store.importableAttempts().map((a) => a.id)).toEqual([ID_A, ID_B]);

    // Declining A and B keeps them locally as guest attempts and stops asking.
    store.declineGuestImport([ID_A, ID_B, ID_A]);
    expect(store.attempts().map((a) => a.id)).toEqual([ID_A, ID_B]);
    expect(store.importableAttempts()).toEqual([]);

    // Practising a new question later prompts only for the new question.
    store.save(attempt(ID_C));
    expect(store.importableAttempts().map((a) => a.id)).toEqual([ID_C]);

    // Removing guest attempts after upload removes them and cleans declined ids.
    store.removeGuestAttempts([]);
    store.removeGuestAttempts([ID_A, ID_C]);
    expect(store.attempts().map((a) => a.id)).toEqual([ID_B]);
    expect(store.importableAttempts()).toEqual([]);
  });

  it("keeps pending uploads in memory when storage writes fail and flushes them when writes recover", () => {
    const storage = createFakeStorage();
    storage.writesFail = () => true;
    const store = storeOn(storage);

    store.enqueuePending(attempt(ID_A));
    expect(store.pendingUploads().map((a) => a.id)).toEqual([ID_A]);

    // Removing an in-memory pending item while writes still fail drops it from memory.
    store.removePending([ID_A]);
    expect(store.pendingUploads()).toEqual([]);

    store.enqueuePending(attempt(ID_B));
    storage.writesFail = () => false;
    store.enqueuePending(harmony(ID_C));
    expect(
      storeOn(storage)
        .pendingUploads()
        .map((a) => a.id),
    ).toEqual([ID_B, ID_C]);
  });

  it("ignores removePending, removeGuestAttempts and declineGuestImport safely when storage is empty, unreadable, unavailable or newer", () => {
    for (const initial of [
      undefined,
      "{oops",
      stored({ schemaVersion: 5, attempts: [] }),
    ]) {
      const storage = createFakeStorage(
        initial === undefined ? {} : { [GUEST_PROGRESS_KEY]: initial },
      );
      const store = storeOn(storage);
      store.removePending([ID_A]);
      store.removeGuestAttempts([ID_A]);
      store.declineGuestImport([ID_A]);
      expect(storage.writes).toEqual([]);
    }

    const blocked = createFakeStorage();
    blocked.readsFail = true;
    const blockedStore = storeOn(blocked);
    blockedStore.save(attempt(ID_A));
    blockedStore.removeGuestAttempts([ID_A]);
    expect(blockedStore.attempts()).toEqual([]);
  });
});

describe("migrating older data (version 1 -> version 4)", () => {
  it("reads version 1 attempts as migrated version 4 without writing", () => {
    const v1 = stored({
      schemaVersion: 1,
      attempts: [exampleV1Attempt(ID_A)],
    });
    const storage = createFakeStorage({ [GUEST_PROGRESS_KEY]: v1 });
    expect(storeOn(storage).attempts()).toEqual([
      exampleAttempt(ID_A, null, { sessionKind: "level", timeZone: null }),
    ]);
    expect(storage.writes).toEqual([]);
    expect(storage.items.get(GUEST_PROGRESS_KEY)).toBe(v1);
  });

  it("rewrites migrated version 1 data at version 4 alongside the new attempt on save", () => {
    const v1 = stored({
      schemaVersion: 1,
      attempts: [exampleV1Attempt(ID_A)],
    });
    const storage = createFakeStorage({ [GUEST_PROGRESS_KEY]: v1 });
    storeOn(storage).save(harmony(ID_B));

    expect(storage.items.has(UNREADABLE_PROGRESS_KEY)).toBe(false);
    expect(JSON.parse(storage.items.get(GUEST_PROGRESS_KEY) ?? "null")).toEqual(
      {
        schemaVersion: 4,
        dailyGoal: 1,
        attempts: [
          exampleAttempt(ID_A, null, { sessionKind: "level", timeZone: null }),
          harmony(ID_B),
        ],
        pendingUploads: [],
        declinedImportIds: [],
      },
    );
  });
});

describe("unreadable data and storage failures", () => {
  it.each([
    ["text that is not JSON", "{oops"],
    ["JSON of the wrong shape", stored([1, 2, 3])],
    ["no schema version", stored({ attempts: [attempt(ID_A)] })],
    ["an older version with no migration", stored({ schemaVersion: 0 })],
    [
      "a version 4 attempt that fails validation",
      stored({
        schemaVersion: 4,
        dailyGoal: 1,
        attempts: [{ ...attempt(ID_A), seed: -1 }],
        pendingUploads: [],
        declinedImportIds: [],
      }),
    ],
  ])("treats %s as an empty store", (_, raw) => {
    const storage = createFakeStorage({ [GUEST_PROGRESS_KEY]: raw });
    expect(() => storeOn(storage).attempts()).not.toThrow();
    expect(storeOn(storage).attempts()).toEqual([]);
    expect(storage.writes).toEqual([]);
  });

  it("keeps the bad value under a backup key, then starts afresh", () => {
    const storage = createFakeStorage({ [GUEST_PROGRESS_KEY]: "{oops" });
    const store = storeOn(storage);
    store.save(attempt(ID_A));

    expect(storage.items.get(UNREADABLE_PROGRESS_KEY)).toBe("{oops");
    expect(storeOn(storage).attempts()).toEqual([attempt(ID_A)]);
  });

  it("backs up unreadable data on enqueuePending too", () => {
    const storage = createFakeStorage({ [GUEST_PROGRESS_KEY]: "{oops" });
    const store = storeOn(storage);
    store.enqueuePending(attempt(ID_A));

    expect(storage.items.get(UNREADABLE_PROGRESS_KEY)).toBe("{oops");
    expect(storeOn(storage).pendingUploads()).toEqual([attempt(ID_A)]);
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

  it("carries on in memory when reads or reaching storage throw, and flushes once writes recover", () => {
    const blocked = openGuestStore(() => {
      throw new DOMException("The operation is insecure.", "SecurityError");
    });
    blocked.save(attempt(ID_A));
    expect(blocked.attempts()).toEqual([attempt(ID_A)]);

    const storage = createFakeStorage();
    const store = storeOn(storage);
    store.save(attempt(ID_A));
    storage.writesFail = () => true;
    store.save(attempt(ID_B));
    storage.writesFail = () => false;
    store.save(attempt(ID_C));
    expect(
      storeOn(storage)
        .attempts()
        .map((a) => a.id),
    ).toEqual([ID_A, ID_B, ID_C]);
  });

  it("leaves a newer schema version (5+) untouched", () => {
    const newer = stored({ schemaVersion: 5, attempts: [], streak: 3 });
    const storage = createFakeStorage({ [GUEST_PROGRESS_KEY]: newer });
    const store = storeOn(storage);
    store.save(attempt(ID_A));
    store.enqueuePending(harmony(ID_B));

    expect(storage.items.get(GUEST_PROGRESS_KEY)).toBe(newer);
    expect(storage.writes).toEqual([]);
    expect(store.attempts()).toEqual([attempt(ID_A)]);
    expect(store.pendingUploads()).toEqual([harmony(ID_B)]);
  });
});
