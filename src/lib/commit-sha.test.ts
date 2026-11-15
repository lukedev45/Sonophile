import { describe, expect, it } from "vitest";
import { readCommitSha, UNKNOWN_COMMIT } from "./commit-sha";

const sha = "0123456789abcdef0123456789abcdef01234567";

describe("readCommitSha", () => {
  it("returns COMMIT_SHA when it is a full lowercase SHA", () => {
    expect(readCommitSha({ COMMIT_SHA: sha })).toBe(sha);
  });

  it('reports "unknown" when COMMIT_SHA is not set', () => {
    expect(readCommitSha({})).toBe(UNKNOWN_COMMIT);
    expect(readCommitSha({ COMMIT_SHA: undefined })).toBe(UNKNOWN_COMMIT);
  });

  it("ignores unrelated environment variables", () => {
    expect(readCommitSha({ COMMIT_SHA: sha, NODE_ENV: "production" })).toBe(
      sha,
    );
  });

  it.each([
    ["an empty string", ""],
    ["a short SHA", sha.slice(0, 7)],
    ["a SHA with a character too many", `${sha}0`],
    ["an uppercase SHA", sha.toUpperCase()],
    ["a non-hex string", "g".repeat(40)],
    ["a SHA with surrounding whitespace", ` ${sha} `],
  ])("throws when COMMIT_SHA is %s", (_description, value) => {
    expect(() => readCommitSha({ COMMIT_SHA: value })).toThrow(
      "must be a full 40-character lowercase git SHA",
    );
  });
});
