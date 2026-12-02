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
  mainSteps: z
    .array(
      z.object({
        inputs: z.object({
          runCommand: z.array(z.string()),
        }),
      }),
    )
    .min(1),
});

const parsedDocument = documentSchema.parse(documentJson);
const imageTagPattern = new RegExp(
  parsedDocument.parameters.ImageTag.allowedPattern,
);
const runCommand = parsedDocument.mainSteps[0]?.inputs.runCommand ?? [];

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

describe("Sonophile-Deploy command ordering and safety", () => {
  it("aborts immediately on any failed step (including a failed migration)", () => {
    expect(runCommand[0]).toBe("set -eu");
  });

  it("fetches secrets from /sonophile/prod with decryption into a root-only temp file with cleanup", () => {
    const fetchIndex = runCommand.findIndex(
      (line) =>
        line.includes("aws ssm get-parameters-by-path") &&
        line.includes("--path /sonophile/prod") &&
        line.includes("--with-decryption"),
    );
    const umaskIndex = runCommand.findIndex((line) => line === "umask 077");
    const chmodIndex = runCommand.findIndex((line) =>
      line.includes("chmod 600 /etc/sonophile/app.env.new"),
    );
    const trapIndex = runCommand.findIndex(
      (line) =>
        line.includes("trap") &&
        line.includes("rm -f /etc/sonophile/app.env.new"),
    );

    expect(umaskIndex).toBeGreaterThanOrEqual(0);
    expect(trapIndex).toBeGreaterThanOrEqual(0);
    expect(fetchIndex).toBeGreaterThan(umaskIndex);
    expect(chmodIndex).toBeGreaterThan(fetchIndex);
  });

  it("runs prisma migrate deploy from the new image before promoting env, rewriting .env or replacing the app container", () => {
    const pullIndex = runCommand.findIndex((line) =>
      line.includes("docker compose pull"),
    );
    const fetchIndex = runCommand.findIndex((line) =>
      line.includes("aws ssm get-parameters-by-path"),
    );
    const migrateIndex = runCommand.findIndex(
      (line) =>
        line.includes("IMAGE_TAG='{{ ImageTag }}'") &&
        line.includes("docker compose run") &&
        line.includes("--env-from-file /etc/sonophile/app.env.new") &&
        line.includes("SSL_CERT_FILE=/app/certs/rds-eu-north-1-bundle.pem") &&
        line.includes("migrate deploy"),
    );
    const promoteEnvIndex = runCommand.findIndex((line) =>
      line.includes("mv /etc/sonophile/app.env.new /etc/sonophile/app.env"),
    );
    const envDeleteIndex = runCommand.findIndex((line) =>
      line.includes("sed -i '/^IMAGE_TAG=/d' .env"),
    );
    const upIndex = runCommand.findIndex((line) =>
      line.includes("docker compose up"),
    );

    expect(pullIndex).toBeGreaterThanOrEqual(0);
    expect(fetchIndex).toBeGreaterThan(pullIndex);
    expect(migrateIndex).toBeGreaterThan(fetchIndex);
    expect(promoteEnvIndex).toBeGreaterThan(migrateIndex);
    expect(envDeleteIndex).toBeGreaterThan(promoteEnvIndex);
    expect(upIndex).toBeGreaterThan(envDeleteIndex);
  });

  it("verifies that DATABASE_URL was fetched before attempting migrations", () => {
    const checkIndex = runCommand.findIndex((line) =>
      line.includes("grep -q '^DATABASE_URL=' /etc/sonophile/app.env.new"),
    );
    const migrateIndex = runCommand.findIndex((line) =>
      line.includes("migrate deploy"),
    );
    expect(checkIndex).toBeGreaterThanOrEqual(0);
    expect(migrateIndex).toBeGreaterThan(checkIndex);
  });
});
