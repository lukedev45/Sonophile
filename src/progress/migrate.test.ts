import { describe, expect, it } from "vitest";
import { z } from "zod";
import { exampleAttempt } from "./example-attempt.testutil";
import { type Migration, MIGRATIONS, migrateGuestProgress } from "./migrate";
import { GUEST_SCHEMA_VERSION } from "./schema";

// A made-up version 0 that stored the attempts under another name, and the
// step that turns it into version 1. No version 0 ever existed; this proves the
// chain works before a real migration is needed. Like a real step, it parses
// the old shape with Zod, and throws if the data does not fit it.
const FROM_0: Migration = {
  from: 0,
  migrate: (data) => {
    const { history } = z.object({ history: z.array(z.unknown()) }).parse(data);
    return { schemaVersion: 1, attempts: history };
  },
};

describe("migrateGuestProgress", () => {
  it("has no migrations yet, because version 1 is the first", () => {
    expect(GUEST_SCHEMA_VERSION).toBe(1);
    expect(MIGRATIONS).toEqual([]);
  });

  it("returns data at the current version unchanged", () => {
    const progress = { schemaVersion: 1, attempts: [exampleAttempt()] };
    expect(migrateGuestProgress(progress)).toEqual({
      status: "current",
      progress,
    });
  });

  it("migrates older data step by step to the current version", () => {
    const old = { schemaVersion: 0, history: [exampleAttempt()] };
    expect(migrateGuestProgress(old, [FROM_0])).toEqual({
      status: "current",
      progress: { schemaVersion: 1, attempts: [exampleAttempt()] },
    });
  });

  it("finds older data invalid when no migration starts from its version", () => {
    const old = { schemaVersion: 0, history: [exampleAttempt()] };
    expect(migrateGuestProgress(old)).toEqual({ status: "invalid" });
    expect(
      migrateGuestProgress({ ...old, schemaVersion: -1 }, [FROM_0]),
    ).toEqual({ status: "invalid" });
  });

  it("finds data invalid when a migration throws or gives bad data", () => {
    expect(
      migrateGuestProgress({ schemaVersion: 0, history: [{ id: 1 }] }, [
        FROM_0,
      ]),
    ).toEqual({ status: "invalid" });
    // FROM_0 throws: version 0 data without its history.
    expect(migrateGuestProgress({ schemaVersion: 0 }, [FROM_0])).toEqual({
      status: "invalid",
    });
  });

  it("reports a newer version without touching the data", () => {
    const newer = { schemaVersion: 2, attempts: [], streak: 3 };
    expect(migrateGuestProgress(newer, [FROM_0])).toEqual({
      status: "newer",
      schemaVersion: 2,
    });
    expect(newer).toEqual({ schemaVersion: 2, attempts: [], streak: 3 });
  });

  it.each([
    ["no version", { attempts: [] }],
    ["a version that is text", { schemaVersion: "1", attempts: [] }],
    ["a version that is not whole", { schemaVersion: 1.5, attempts: [] }],
    ["an array", []],
    ["a number", 1],
    ["null", null],
  ])("finds %s invalid", (_, data) => {
    expect(migrateGuestProgress(data)).toEqual({ status: "invalid" });
  });

  it("finds current-version data that fails validation invalid", () => {
    expect(
      migrateGuestProgress({ schemaVersion: 1, attempts: [{ id: 1 }] }),
    ).toEqual({ status: "invalid" });
  });
});
