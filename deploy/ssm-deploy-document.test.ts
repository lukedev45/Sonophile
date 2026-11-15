import { describe, expect, it } from "vitest";
import { z } from "zod";
import { readCommitSha } from "../src/lib/commit-sha";
import documentJson from "./ssm-deploy-document.json";

// The deploy role can run this document as root on the instance, and the
// ImageTag value is pasted into its shell script. The allowedPattern is what
// stops anyone holding that role from injecting commands, so check it here.
const documentSchema = z.object({
  parameters: z.object({
    ImageTag: z.object({ allowedPattern: z.string() }),
  }),
});

const imageTagPattern = new RegExp(
  documentSchema.parse(documentJson).parameters.ImageTag.allowedPattern,
);

const sha = "0123456789abcdef0123456789abcdef01234567";

function acceptedByDocument(value: string): boolean {
  return imageTagPattern.test(value);
}

function acceptedByApp(value: string): boolean {
  try {
    readCommitSha({ COMMIT_SHA: value });
    return true;
  } catch {
    return false;
  }
}

describe("Sonophile-Deploy document ImageTag pattern", () => {
  it("accepts a full lowercase commit SHA", () => {
    expect(acceptedByDocument(sha)).toBe(true);
  });

  it.each([
    ["a command after the SHA", `${sha}; reboot`],
    ["a command substitution", "$(reboot)"],
    ["a quote that would end the shell string", `${sha}'`],
    ["a newline", `${sha}\nreboot`],
    ["a short SHA", sha.slice(0, 7)],
    ["an uppercase SHA", sha.toUpperCase()],
    ["an empty value", ""],
  ])("rejects %s", (_description, value) => {
    expect(acceptedByDocument(value)).toBe(false);
  });

  it("accepts exactly what the app accepts as COMMIT_SHA", () => {
    const samples = [sha, sha.slice(0, 7), sha.toUpperCase(), `${sha}0`, ""];
    for (const value of samples) {
      expect(acceptedByDocument(value)).toBe(acceptedByApp(value));
    }
  });
});
