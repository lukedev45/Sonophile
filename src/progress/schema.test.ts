import { describe, expect, it } from "vitest";
import { MAX_SEED } from "@/theory";
import {
  exampleAttempt,
  exampleHarmonyAttempt,
} from "./example-attempt.testutil";
import {
  type Attempt,
  attemptSchema,
  GUEST_SCHEMA_VERSION,
  guestProgressSchema,
  MAX_INT4,
} from "./schema";

// The example melody attempt with one field replaced, as stored data might be.
function withField(field: string, value: unknown): Record<string, unknown> {
  return { ...exampleAttempt(), [field]: value };
}

function withItem(field: string, value: unknown): Record<string, unknown> {
  const attempt = exampleAttempt();
  const [first, ...rest] = attempt.items;
  return { ...attempt, items: [{ ...first, [field]: value }, ...rest] };
}

function withAsked(field: string, value: unknown): Record<string, unknown> {
  const attempt = exampleAttempt();
  const [first, ...rest] = attempt.items;
  const asked = { ...first?.asked, [field]: value };
  return { ...attempt, items: [{ ...first, asked }, ...rest] };
}

function withHarmonyField(
  field: string,
  value: unknown,
): Record<string, unknown> {
  return { ...exampleHarmonyAttempt(), [field]: value };
}

function withHarmonyItem(
  field: string,
  value: unknown,
): Record<string, unknown> {
  const attempt = exampleHarmonyAttempt();
  const [first, ...rest] = attempt.items;
  return { ...attempt, items: [{ ...first, [field]: value }, ...rest] };
}

function withHarmonyAsked(
  field: string,
  value: unknown,
): Record<string, unknown> {
  const attempt = exampleHarmonyAttempt();
  const [first, ...rest] = attempt.items;
  const asked = { ...first?.asked, [field]: value };
  return { ...attempt, items: [{ ...first, asked }, ...rest] };
}

describe("attemptSchema", () => {
  it("accepts melody and harmony attempts and returns them unchanged", () => {
    expect(attemptSchema.parse(exampleAttempt())).toEqual(exampleAttempt());
    expect(attemptSchema.parse(exampleHarmonyAttempt())).toEqual(
      exampleHarmonyAttempt(),
    );
  });

  it("accepts null sessionId and null timeZone (for migrated attempts) and review sessionKind", () => {
    expect(
      attemptSchema.parse({ ...exampleAttempt(), sessionId: null }).sessionId,
    ).toBeNull();
    expect(
      attemptSchema.parse({ ...exampleHarmonyAttempt(), sessionId: null })
        .sessionId,
    ).toBeNull();
    expect(
      attemptSchema.parse({
        ...exampleAttempt(),
        timeZone: null,
        sessionKind: "review",
      }),
    ).toMatchObject({ timeZone: null, sessionKind: "review" });
  });

  it("accepts the limits of each number", () => {
    const attempt: Attempt = {
      ...exampleAttempt(),
      seed: MAX_SEED,
      generatorVersion: MAX_INT4,
      responseTimeMs: MAX_INT4,
      cadenceReplays: MAX_INT4,
      questionReplays: MAX_INT4,
    };
    expect(attemptSchema.safeParse(attempt).success).toBe(true);
    expect(
      attemptSchema.safeParse({
        ...attempt,
        seed: 0,
        responseTimeMs: 0,
        cadenceReplays: 0,
        questionReplays: 0,
      }).success,
    ).toBe(true);
    expect(
      attemptSchema.safeParse(withAsked("scalePosition", -MAX_INT4)).success,
    ).toBe(true);
    expect(
      attemptSchema.safeParse(withAsked("scalePosition", MAX_INT4)).success,
    ).toBe(true);
  });

  it("accepts any key and degree the theory module writes", () => {
    const attempt = exampleAttempt();
    const minor = {
      ...attempt,
      key: "F# harmonic minor",
      items: attempt.items.map((item) => ({
        ...item,
        asked: { ...item.asked, degree: "b3" },
        given: "#4",
      })),
    };
    expect(attemptSchema.safeParse(minor).success).toBe(true);
  });

  it("accepts any canonical roman numeral the theory module writes", () => {
    const attempt = exampleHarmonyAttempt();
    const varied = {
      ...attempt,
      key: "Eb minor",
      items: [
        { position: 0, asked: { numeral: "i" }, given: "bIII", correct: false },
        {
          position: 1,
          asked: { numeral: "vii°" },
          given: "III+",
          correct: false,
        },
        {
          position: 2,
          asked: { numeral: "bVII" },
          given: "#iv°",
          correct: false,
        },
      ],
    };
    expect(attemptSchema.safeParse(varied).success).toBe(true);
  });

  it("accepts a scale position below the tonic", () => {
    expect(
      attemptSchema.safeParse(withAsked("scalePosition", -3)).success,
    ).toBe(true);
  });

  it("accepts electric-piano attempts for both melody and harmony", () => {
    expect(
      attemptSchema.parse({
        ...exampleAttempt(),
        instrument: "electric-piano",
      }).instrument,
    ).toBe("electric-piano");
    expect(
      attemptSchema.parse({
        ...exampleHarmonyAttempt(),
        instrument: "electric-piano",
      }).instrument,
    ).toBe("electric-piano");
  });

  it.each([
    ["id", "not-a-uuid"],
    ["id", "123e4567-e89b-12d3-a456-426614174000"], // version 1, not 4
    ["sessionId", "not-a-uuid"],
    ["sessionId", "123e4567-e89b-12d3-a456-426614174000"], // version 1, not 4
    ["sessionId", ""],
    ["sessionKind", "drill"],
    ["sessionKind", ""],
    ["exercise", "intervals"],
    ["levelId", ""],
    ["seed", -1],
    ["seed", MAX_SEED + 1],
    ["seed", 1.5],
    ["generatorVersion", 0],
    ["generatorVersion", MAX_INT4 + 1],
    ["key", "D"],
    ["key", "d major"],
    ["key", "D Major"],
    ["key", "H major"],
    ["instrument", ""],
    ["instrument", "kazoo"],
    ["fullyCorrect", "false"],
    ["responseTimeMs", -1],
    ["responseTimeMs", MAX_INT4 + 1],
    ["responseTimeMs", 4210.5],
    ["cadenceReplays", -1],
    ["cadenceReplays", MAX_INT4 + 1],
    ["questionReplays", MAX_INT4 + 1],
    ["questionReplays", 0.5],
    ["answeredAt", "25/11/2026"],
    ["answeredAt", "2026-11-25T09:30:00.000+01:00"],
    ["timeZone", ""],
    ["timeZone", "Mars/Olympus"],
    ["timeZone", " Europe/London"],
    ["items", []],
  ])("rejects a melody attempt with %s set to %j", (field, value) => {
    expect(attemptSchema.safeParse(withField(field, value)).success).toBe(
      false,
    );
  });

  it.each([
    ["position", -1],
    ["position", MAX_INT4 + 1],
    ["position", 0.5],
    ["given", "8"],
    ["given", "three"],
    ["given", "I"],
    ["given", ""],
    ["correct", 1],
  ])("rejects a melody item with %s set to %j", (field, value) => {
    expect(attemptSchema.safeParse(withItem(field, value)).success).toBe(false);
  });

  it.each([
    ["degree", "0"],
    ["degree", "3b"],
    ["scalePosition", 1.5],
    ["scalePosition", MAX_INT4 + 1],
    ["scalePosition", -MAX_INT4 - 1],
  ])("rejects a melody item asked with %s set to %j", (field, value) => {
    expect(attemptSchema.safeParse(withAsked(field, value)).success).toBe(
      false,
    );
  });

  it.each([
    ["numeral", ""],
    ["numeral", "1"],
    ["numeral", "b3"],
    ["numeral", "VIII"],
    ["numeral", "I7"],
    // Accepted by parseRomanNumeral, but not canonical (writes back as "vii°").
    ["numeral", "viio"],
    ["numeral", " I"],
    ["numeral", "Iv"],
  ])("rejects a harmony item asked with %s set to %j", (field, value) => {
    expect(
      attemptSchema.safeParse(withHarmonyAsked(field, value)).success,
    ).toBe(false);
  });

  it.each([
    ["position", -1],
    ["given", ""],
    ["given", "3"],
    ["given", "viio"],
    ["given", "VII+1"],
    ["correct", "true"],
  ])("rejects a harmony item with %s set to %j", (field, value) => {
    expect(attemptSchema.safeParse(withHarmonyItem(field, value)).success).toBe(
      false,
    );
  });

  it("rejects mismatched exercise and item shapes", () => {
    expect(
      attemptSchema.safeParse({
        ...exampleAttempt(),
        items: exampleHarmonyAttempt().items,
      }).success,
    ).toBe(false);
    expect(
      attemptSchema.safeParse({
        ...exampleHarmonyAttempt(),
        items: exampleAttempt().items,
      }).success,
    ).toBe(false);
  });

  it.each([
    "id",
    "sessionId",
    "sessionKind",
    "exercise",
    "key",
    "instrument",
    "questionReplays",
    "timeZone",
    "items",
  ])("rejects an attempt without %s", (field) => {
    const attempt: Record<string, unknown> = exampleAttempt();
    delete attempt[field];
    expect(attemptSchema.safeParse(attempt).success).toBe(false);
  });

  // Unknown fields are not dropped: the store writes back what it read, so a
  // dropped field would be lost for good.
  it("rejects unknown fields at every level", () => {
    expect(attemptSchema.safeParse(withField("extra", 1)).success).toBe(false);
    expect(attemptSchema.safeParse(withField("phraseReplays", 0)).success).toBe(
      false,
    );
    expect(attemptSchema.safeParse(withItem("extra", 1)).success).toBe(false);
    expect(attemptSchema.safeParse(withAsked("extra", 1)).success).toBe(false);
    expect(attemptSchema.safeParse(withHarmonyField("extra", 1)).success).toBe(
      false,
    );
    expect(attemptSchema.safeParse(withHarmonyItem("extra", 1)).success).toBe(
      false,
    );
    expect(attemptSchema.safeParse(withHarmonyAsked("extra", 1)).success).toBe(
      false,
    );
  });
});

describe("guestProgressSchema", () => {
  it("accepts version 4 with dailyGoal, attempts, pendingUploads and declinedImportIds", () => {
    expect(GUEST_SCHEMA_VERSION).toBe(4);
    const empty = {
      schemaVersion: GUEST_SCHEMA_VERSION,
      dailyGoal: 1,
      attempts: [],
      pendingUploads: [],
      declinedImportIds: [],
    };
    const full = {
      schemaVersion: 4,
      dailyGoal: 3,
      attempts: [exampleAttempt()],
      pendingUploads: [exampleHarmonyAttempt()],
      declinedImportIds: [exampleAttempt().id],
    };
    expect(guestProgressSchema.parse(empty)).toEqual(empty);
    expect(guestProgressSchema.parse(full)).toEqual(full);
  });

  it("rejects any other version, bad dailyGoal, unknown fields, non-uuid decline ids and bad attempts", () => {
    for (const progress of [
      {
        schemaVersion: 3,
        dailyGoal: 1,
        attempts: [],
        pendingUploads: [],
        declinedImportIds: [],
      },
      {
        schemaVersion: 5,
        dailyGoal: 1,
        attempts: [],
        pendingUploads: [],
        declinedImportIds: [],
      },
      {
        schemaVersion: 4,
        dailyGoal: 0,
        attempts: [],
        pendingUploads: [],
        declinedImportIds: [],
      },
      {
        schemaVersion: 4,
        dailyGoal: 4,
        attempts: [],
        pendingUploads: [],
        declinedImportIds: [],
      },
      { dailyGoal: 1, attempts: [], pendingUploads: [], declinedImportIds: [] },
      { schemaVersion: 4, attempts: [] },
      {
        schemaVersion: 4,
        dailyGoal: 1,
        attempts: [],
        pendingUploads: [],
        declinedImportIds: ["not-a-uuid"],
      },
      {
        schemaVersion: 4,
        dailyGoal: 1,
        attempts: [],
        pendingUploads: [],
        declinedImportIds: [],
        extra: true,
      },
      {
        schemaVersion: 4,
        dailyGoal: 1,
        attempts: [{ id: 1 }],
        pendingUploads: [],
        declinedImportIds: [],
      },
      [],
      null,
    ]) {
      expect(guestProgressSchema.safeParse(progress).success).toBe(false);
    }
  });
});
