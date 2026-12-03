import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  ATTEMPT_IDS,
  exampleAttempt,
  exampleHarmonyAttempt,
  exampleV1Attempt,
  exampleV23Attempt,
  exampleV23HarmonyAttempt,
} from "./example-attempt.testutil";
import { type Migration, MIGRATIONS, migrateGuestProgress } from "./migrate";
import { GUEST_SCHEMA_VERSION } from "./schema";

// A made-up version 0 that stored version 1 attempts under another name, used
// to prove multi-step chaining (0 -> 1 -> 2 -> 3 -> 4).
const FROM_0: Migration = {
  from: 0,
  migrate: (data) => {
    const { history } = z.object({ history: z.array(z.unknown()) }).parse(data);
    return { schemaVersion: 1, attempts: history };
  },
};

const [ID_A, ID_B] = ATTEMPT_IDS;

describe("migrateGuestProgress", () => {
  it("is at version 4 with the 1 -> 2 -> 3 -> 4 migration chain", () => {
    expect(GUEST_SCHEMA_VERSION).toBe(4);
    expect(MIGRATIONS.map((step) => step.from)).toEqual([1, 2, 3]);
  });

  it("returns data at the current version unchanged", () => {
    const progress = {
      schemaVersion: 4,
      dailyGoal: 2 as const,
      attempts: [exampleAttempt()],
      pendingUploads: [exampleHarmonyAttempt()],
      declinedImportIds: [exampleAttempt().id],
    };
    expect(migrateGuestProgress(progress)).toEqual({
      status: "current",
      progress,
    });
  });

  it("migrates version 3 data to version 4 adding sessionKind='level', timeZone=null and dailyGoal=1", () => {
    const v3 = {
      schemaVersion: 3,
      attempts: [exampleV23Attempt(ID_A)],
      pendingUploads: [exampleV23HarmonyAttempt(ID_B)],
      declinedImportIds: [ID_A],
    };
    expect(migrateGuestProgress(v3)).toEqual({
      status: "current",
      progress: {
        schemaVersion: 4,
        dailyGoal: 1,
        attempts: [
          exampleAttempt(ID_A, undefined, {
            sessionKind: "level",
            timeZone: null,
          }),
        ],
        pendingUploads: [
          exampleHarmonyAttempt(ID_B, undefined, {
            sessionKind: "level",
            timeZone: null,
          }),
        ],
        declinedImportIds: [ID_A],
      },
    });
  });

  it("migrates version 2 data through version 3 to version 4 preserving all attempts", () => {
    const v2 = {
      schemaVersion: 2,
      attempts: [exampleV23Attempt(ID_A), exampleV23HarmonyAttempt(ID_B)],
    };
    expect(migrateGuestProgress(v2)).toEqual({
      status: "current",
      progress: {
        schemaVersion: 4,
        dailyGoal: 1,
        attempts: [
          exampleAttempt(ID_A, undefined, {
            sessionKind: "level",
            timeZone: null,
          }),
          exampleHarmonyAttempt(ID_B, undefined, {
            sessionKind: "level",
            timeZone: null,
          }),
        ],
        pendingUploads: [],
        declinedImportIds: [],
      },
    });
  });

  it("migrates version 1 data through versions 2 and 3 to version 4, keeping every existing field and item", () => {
    const v1 = {
      schemaVersion: 1,
      attempts: [
        exampleV1Attempt(ID_A),
        {
          ...exampleV1Attempt(ID_B),
          levelId: "melody-minor-5",
          key: "Eb minor",
          fullyCorrect: true,
          phraseReplays: 0,
          items: [
            {
              position: 0,
              asked: { degree: "b3", scalePosition: 2 },
              given: "b3",
              correct: true,
            },
          ],
        },
      ],
    };

    expect(migrateGuestProgress(v1)).toEqual({
      status: "current",
      progress: {
        schemaVersion: 4,
        dailyGoal: 1,
        attempts: [
          exampleAttempt(ID_A, null, { sessionKind: "level", timeZone: null }),
          {
            ...exampleAttempt(ID_B, null, {
              sessionKind: "level",
              timeZone: null,
            }),
            levelId: "melody-minor-5",
            key: "Eb minor",
            fullyCorrect: true,
            questionReplays: 0,
            items: [
              {
                position: 0,
                asked: { degree: "b3", scalePosition: 2 },
                given: "b3",
                correct: true,
              },
            ],
          },
        ],
        pendingUploads: [],
        declinedImportIds: [],
      },
    });
  });

  it("migrates empty version 1 data to version 4", () => {
    expect(migrateGuestProgress({ schemaVersion: 1, attempts: [] })).toEqual({
      status: "current",
      progress: {
        schemaVersion: 4,
        dailyGoal: 1,
        attempts: [],
        pendingUploads: [],
        declinedImportIds: [],
      },
    });
  });

  it("chains multiple migration steps to reach the current version", () => {
    const old = { schemaVersion: 0, history: [exampleV1Attempt(ID_A)] };
    expect(migrateGuestProgress(old, [FROM_0, ...MIGRATIONS])).toEqual({
      status: "current",
      progress: {
        schemaVersion: 4,
        dailyGoal: 1,
        attempts: [
          exampleAttempt(ID_A, null, { sessionKind: "level", timeZone: null }),
        ],
        pendingUploads: [],
        declinedImportIds: [],
      },
    });
  });

  it("finds older data invalid when no migration starts from its version", () => {
    const old = { schemaVersion: 0, history: [exampleV1Attempt()] };
    expect(migrateGuestProgress(old)).toEqual({ status: "invalid" });
    expect(
      migrateGuestProgress({ ...old, schemaVersion: -1 }, [
        FROM_0,
        ...MIGRATIONS,
      ]),
    ).toEqual({ status: "invalid" });
  });

  it.each([
    ["missing attempts", { schemaVersion: 1 }],
    ["unknown top-level field", { schemaVersion: 1, attempts: [], extra: 1 }],
    [
      "unknown attempt field",
      { schemaVersion: 1, attempts: [{ ...exampleV1Attempt(), extra: 1 }] },
    ],
    [
      "questionReplays instead of phraseReplays",
      {
        schemaVersion: 1,
        attempts: [
          (() => {
            const copy = exampleV1Attempt();
            delete copy.phraseReplays;
            return { ...copy, questionReplays: 2 };
          })(),
        ],
      },
    ],
    [
      "invalid key",
      {
        schemaVersion: 1,
        attempts: [{ ...exampleV1Attempt(), key: "not a key" }],
      },
    ],
    [
      "empty items",
      { schemaVersion: 1, attempts: [{ ...exampleV1Attempt(), items: [] }] },
    ],
    [
      "invalid degree",
      {
        schemaVersion: 1,
        attempts: [
          {
            ...exampleV1Attempt(),
            items: [
              {
                position: 0,
                asked: { degree: "8", scalePosition: 0 },
                given: "1",
                correct: false,
              },
            ],
          },
        ],
      },
    ],
    [
      "malformed version 2 with unknown field",
      { schemaVersion: 2, attempts: [], extra: true },
    ],
    [
      "malformed version 3 with unknown field",
      {
        schemaVersion: 3,
        attempts: [],
        pendingUploads: [],
        declinedImportIds: [],
        extra: true,
      },
    ],
  ])("finds malformed older data invalid (%s)", (_, data) => {
    expect(migrateGuestProgress(data)).toEqual({ status: "invalid" });
  });

  it("finds data invalid when a migration throws or gives bad data", () => {
    const badResult: Migration = {
      from: 3,
      migrate: () => ({
        schemaVersion: 4,
        dailyGoal: 1,
        attempts: [{ id: 1 }],
        pendingUploads: [],
        declinedImportIds: [],
      }),
    };
    expect(
      migrateGuestProgress(
        {
          schemaVersion: 3,
          attempts: [],
          pendingUploads: [],
          declinedImportIds: [],
        },
        [badResult],
      ),
    ).toEqual({ status: "invalid" });
    // FROM_0 throws: version 0 data without its history.
    expect(
      migrateGuestProgress({ schemaVersion: 0 }, [FROM_0, ...MIGRATIONS]),
    ).toEqual({ status: "invalid" });
  });

  it("reports a newer version without touching the data", () => {
    const newer = { schemaVersion: 5, attempts: [], streak: 3 };
    expect(migrateGuestProgress(newer)).toEqual({
      status: "newer",
      schemaVersion: 5,
    });
    expect(newer).toEqual({ schemaVersion: 5, attempts: [], streak: 3 });
  });

  it.each([
    ["no version", { attempts: [] }],
    ["a version that is text", { schemaVersion: "4", attempts: [] }],
    ["a version that is not whole", { schemaVersion: 4.5, attempts: [] }],
    ["an array", []],
    ["a number", 4],
    ["null", null],
  ])("finds %s invalid", (_, data) => {
    expect(migrateGuestProgress(data)).toEqual({ status: "invalid" });
  });

  it("finds current-version data that fails validation invalid", () => {
    expect(
      migrateGuestProgress({
        schemaVersion: 4,
        dailyGoal: 1,
        attempts: [{ id: 1 }],
        pendingUploads: [],
        declinedImportIds: [],
      }),
    ).toEqual({ status: "invalid" });
  });
});
