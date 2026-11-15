import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import projectJson from "./codebuild-project.json";
import filterGroupsJson from "./codebuild-webhook-filters.json";

// The deploy job only reaches CodeBuild if three names agree: the runs-on
// label in deploy.yml must name the CodeBuild project, and the project's
// webhook filter must match the workflow's name. If they drift apart, GitHub
// waits for a runner that never arrives and the deploy hangs, so check them
// together.
const workflow = readFileSync(
  new URL("../.github/workflows/deploy.yml", import.meta.url),
  "utf8",
);

const projectName = z.object({ name: z.string() }).parse(projectJson).name;
const filterGroups = z
  .array(z.array(z.object({ type: z.string(), pattern: z.string() })))
  .parse(filterGroupsJson);

const workflowName = /^name: (.+)$/m.exec(workflow)?.[1] ?? "";
const workflowNamePattern = new RegExp(
  filterGroups.flat().find((filter) => filter.type === "WORKFLOW_NAME")
    ?.pattern ?? "a pattern that is missing",
);

describe("CodeBuild runner for the deploy job", () => {
  it("is the runner the deploy job asks for", () => {
    expect(workflow).toContain(
      `runs-on: codebuild-${projectName}-\${{ github.run_id }}-\${{ github.run_attempt }}`,
    );
  });

  it("accepts only queued jobs, and only from the workflow in deploy.yml", () => {
    expect(workflowName).toBe("Deploy");
    expect(filterGroups).toEqual([
      [
        { type: "EVENT", pattern: "WORKFLOW_JOB_QUEUED" },
        { type: "WORKFLOW_NAME", pattern: `^${workflowName}$` },
      ],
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
