import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The deploy job only reaches CodeBuild if three names agree: the runs-on
// label in deploy.yml must name the CodeBuild project in infra/deploy.tf, and
// the project's webhook filter must match the workflow's name. If they drift
// apart, GitHub waits for a runner that never arrives and the deploy hangs, so
// check them together.
const workflow = readFileSync(
  new URL("../.github/workflows/deploy.yml", import.meta.url),
  "utf8",
);
const deployTf = readFileSync(
  new URL("../infra/deploy.tf", import.meta.url),
  "utf8",
);

const projectBlock =
  /resource "aws_codebuild_project" "deploy" \{([\s\S]*?)^\}/m.exec(
    deployTf,
  )?.[1] ?? "";
const projectName = /^\s*name\s*=\s*"([^"]+)"/m.exec(projectBlock)?.[1] ?? "";

const webhookBlock =
  /resource "aws_codebuild_webhook" "deploy" \{([\s\S]*?)^\}/m.exec(
    deployTf,
  )?.[1] ?? "";
const filters = Array.from(
  webhookBlock.matchAll(
    /filter\s*\{\s*type\s*=\s*"([^"]+)"\s*pattern\s*=\s*"([^"]+)"\s*\}/g,
  ),
  (match) => ({
    type: match[1] ?? "",
    pattern: match[2] ?? "",
  }),
);

const workflowName = /^name: (.+)$/m.exec(workflow)?.[1] ?? "";
const workflowNamePattern = new RegExp(
  filters.find((filter) => filter.type === "WORKFLOW_NAME")?.pattern ??
    "a pattern that is missing",
);

describe("CodeBuild runner for the deploy job", () => {
  it("is the runner the deploy job asks for", () => {
    expect(projectName).toBe("sonophile-deploy");
    expect(workflow).toContain(
      `runs-on: codebuild-${projectName}-\${{ github.run_id }}-\${{ github.run_attempt }}`,
    );
  });

  it("accepts only queued jobs, and only from the workflow in deploy.yml", () => {
    expect(workflowName).toBe("Deploy");
    expect(filters).toEqual([
      { type: "EVENT", pattern: "WORKFLOW_JOB_QUEUED" },
      { type: "WORKFLOW_NAME", pattern: `^${workflowName}$` },
    ]);
  });

  it.each(["CI", "Deploy preview", "Not Deploy", "deploy"])(
    "rejects jobs from a workflow named %j",
    (otherName) => {
      expect(workflowNamePattern.test(workflowName)).toBe(true);
      expect(workflowNamePattern.test(otherName)).toBe(false);
    },
  );
});
