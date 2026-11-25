import { describe, expect, it } from "vitest";
import { MAX_SEED } from "@/theory";
import { exampleAttempt } from "./example-attempt.testutil";
import {
  type Attempt,
  attemptSchema,
  GUEST_SCHEMA_VERSION,
  guestProgressSchema,
} from "./schema";

// The example attempt with one field replaced, as stored data might be.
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

describe("attemptSchema", () => {
  it("accepts an attempt and returns it unchanged", () => {
    expect(attemptSchema.parse(exampleAttempt())).toEqual(exampleAttempt());
  });

  it("accepts the limits of each number", () => {
    const attempt: Attempt = {
      ...exampleAttempt(),
      seed: MAX_SEED,
      responseTimeMs: 0,
      cadenceReplays: 0,
      phraseReplays: 0,
    };
    expect(attemptSchema.safeParse(attempt).success).toBe(true);
    expect(attemptSchema.safeParse({ ...attempt, seed: 0 }).success).toBe(true);
  });

  // Phase 3 stores minor-key questions in the same format.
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

  it("accepts a scale position below the tonic", () => {
    expect(
      attemptSchema.safeParse(withAsked("scalePosition", -3)).success,
    ).toBe(true);
  });

  it.each([
    ["id", "not-a-uuid"],
    ["id", "123e4567-e89b-12d3-a456-426614174000"], // version 1, not 4
    ["levelId", ""],
    ["seed", -1],
    ["seed", MAX_SEED + 1],
    ["seed", 1.5],
    ["generatorVersion", 0],
    ["key", "D"],
    ["key", "d major"],
    ["key", "D Major"],
    ["key", "H major"],
    ["fullyCorrect", "false"],
    ["responseTimeMs", -1],
    ["responseTimeMs", 4210.5],
    ["cadenceReplays", -1],
    ["phraseReplays", 0.5],
    ["answeredAt", "25/11/2026"],
    ["answeredAt", "2026-11-25T09:30:00.000+01:00"],
    ["items", []],
  ])("rejects %s set to %j", (field, value) => {
    expect(attemptSchema.safeParse(withField(field, value)).success).toBe(
      false,
    );
  });

  it.each([
    ["position", -1],
    ["position", 0.5],
    ["given", "8"],
    ["given", "three"],
    ["given", ""],
    ["correct", 1],
  ])("rejects an item with %s set to %j", (field, value) => {
    expect(attemptSchema.safeParse(withItem(field, value)).success).toBe(false);
  });

  it.each([
    ["degree", "0"],
    ["degree", "3b"],
    ["scalePosition", 1.5],
  ])("rejects an item asked with %s set to %j", (field, value) => {
    expect(attemptSchema.safeParse(withAsked(field, value)).success).toBe(
      false,
    );
  });

  it.each(["id", "key", "items"])("rejects an attempt without %s", (field) => {
    const attempt: Record<string, unknown> = exampleAttempt();
    delete attempt[field];
    expect(attemptSchema.safeParse(attempt).success).toBe(false);
  });

  // Unknown fields are not dropped: the store writes back what it read, so a
  // dropped field would be lost for good.
  it("rejects unknown fields at every level", () => {
    expect(attemptSchema.safeParse(withField("extra", 1)).success).toBe(false);
    expect(attemptSchema.safeParse(withItem("extra", 1)).success).toBe(false);
    expect(attemptSchema.safeParse(withAsked("extra", 1)).success).toBe(false);
  });
});

describe("guestProgressSchema", () => {
  it("accepts the current version with or without attempts", () => {
    const empty = { schemaVersion: GUEST_SCHEMA_VERSION, attempts: [] };
    const full = { schemaVersion: 1, attempts: [exampleAttempt()] };
    expect(guestProgressSchema.parse(empty)).toEqual(empty);
    expect(guestProgressSchema.parse(full)).toEqual(full);
  });

  it("rejects any other version, unknown fields and bad attempts", () => {
    for (const progress of [
      { schemaVersion: 2, attempts: [] },
      { attempts: [] },
      { schemaVersion: 1 },
      { schemaVersion: 1, attempts: [], extra: true },
      { schemaVersion: 1, attempts: [{ id: 1 }] },
      [],
      null,
    ]) {
      expect(guestProgressSchema.safeParse(progress).success).toBe(false);
    }
  });
});
