import { describe, expect, it } from "vitest";
import { z } from "zod";
import { newAttemptId, newSessionId } from "./attempt-id";

describe("newAttemptId", () => {
  it("formats 16 random bytes as a version 4 UUID", () => {
    expect(newAttemptId((bytes) => bytes.fill(0))).toBe(
      "00000000-0000-4000-8000-000000000000",
    );
    expect(newAttemptId((bytes) => bytes.fill(0xff))).toBe(
      "ffffffff-ffff-4fff-bfff-ffffffffffff",
    );
    expect(newAttemptId((bytes) => bytes.map((_, index) => index * 17))).toBe(
      "00112233-4455-4677-8899-aabbccddeeff",
    );
  });

  it("asks for exactly 16 bytes", () => {
    let length = 0;
    newAttemptId((bytes) => {
      length = bytes.length;
      return bytes;
    });
    expect(length).toBe(16);
  });

  it("uses the platform's cryptographic generator by default", () => {
    const ids = Array.from({ length: 100 }, () => newAttemptId());
    for (const id of ids) {
      expect(z.uuidv4().safeParse(id).success).toBe(true);
    }
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("newSessionId", () => {
  it("generates version 4 UUIDs with the same rules", () => {
    expect(newSessionId((bytes) => bytes.fill(0))).toBe(
      "00000000-0000-4000-8000-000000000000",
    );
    expect(z.uuidv4().safeParse(newSessionId()).success).toBe(true);
  });
});
