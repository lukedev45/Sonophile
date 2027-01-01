"""Bounded delivery workflow: mechanical checks -> fresh verifier -> Walkthrough Pack."""

import json
import os
from datetime import datetime, timezone

BRIEF = args.get("brief", "Verify current branch changes and generate an Evidence Pack.")
MAX_TOKENS = int(args.get("max_tokens", 350_000))
MAX_SECONDS = int(args.get("max_seconds", 900))
RUN_VISUAL = bool(args.get("run_visual", False))
RUN_DOMAIN = bool(args.get("run_domain", False))
OPS_DIR = args.get("ops_dir")

CHECKS_SCHEMA = {
    "type": "object",
    "properties": {
        "branch": {"type": "string"},
        "allPassed": {"type": "boolean"},
        "checks": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "name": {"type": "string"},
                    "command": {"type": "string"},
                    "status": {"type": "string", "enum": ["pass", "fail", "skipped"]},
                    "summary": {"type": "string"},
                },
                "required": ["name", "command", "status", "summary"],
            },
        },
        "buildSummary": {"type": "string"},
        "diffStat": {"type": "string"},
    },
    "required": ["branch", "allPassed", "checks", "buildSummary", "diffStat"],
}

VERIFIER_SCHEMA = {
    "type": "object",
    "properties": {
        "verdict": {"type": "string", "enum": ["READY FOR REVIEW", "BLOCKED"]},
        "summary": {"type": "string"},
        "architectureMermaid": {"type": "string"},
        "findings": {"type": "array", "items": {"type": "string"}},
        "unverifiedGaps": {"type": "array", "items": {"type": "string"}},
        "highRiskHunks": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "file": {"type": "string"},
                    "lines": {"type": "string"},
                    "reason": {"type": "string"},
                },
                "required": ["file", "lines", "reason"],
            },
        },
        "interviewQa": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "question": {"type": "string"},
                    "answer": {"type": "string"},
                },
                "required": ["question", "answer"],
            },
        },
    },
    "required": [
        "verdict",
        "summary",
        "architectureMermaid",
        "findings",
        "unverifiedGaps",
        "highRiskHunks",
        "interviewQa",
    ],
}


async def run(_scope):
    phase("1. Mechanical Checks")
    extra_cmds = []
    if RUN_DOMAIN:
        extra_cmds.append("pnpm evidence:domain -- --seeds=200")
    if RUN_VISUAL:
        extra_cmds.append("pnpm evidence:visual")
    extra_note = (
        f"Also run: {', '.join(extra_cmds)}."
        if extra_cmds
        else "Skip evidence:domain and evidence:visual unless requested."
    )
    check_report = await agent(
        f"""Run verification commands on this branch without editing source files:
1. git branch --show-current && git diff --stat origin/main...HEAD
2. pnpm lint
3. pnpm format:check
4. pnpm typecheck
5. pnpm test
6. pnpm build (record prerendered static route count vs dynamic routes)
{extra_note}
Return structured results for every command executed.""",
        schema=CHECKS_SCHEMA,
        role="Mechanical Check Runner",
        model="flash",
    )
    log("Checks allPassed:", check_report["allPassed"])

    phase("2. Independent Verification")
    verifier_report = await agent(
        f"""You are an independent verifier (fresh context, read-only audit) checking branch `{check_report['branch']}`.
Brief / Goal: {BRIEF}

Mechanical Check Results:
{json.dumps(check_report, indent=2)}

Inspect `git diff origin/main...HEAD` and modified files directly:
- Confirm zero weakened checks, zero leaked secrets, zero violations of AGENTS.md invariants.
- Confirm prerendered route counts and pure-module isolation remain intact.
- List honest `unverifiedGaps` (what could not be tested locally, e.g. real iPhone Safari audio, live Google OAuth, real RDS TLS, Sentry EU).
- Flag up to 3 `highRiskHunks` worth Luke reading line-by-line.
- Write 3–5 concise `interviewQa` items so Luke can defend the design trade-offs in an interview.""",
        schema=VERIFIER_SCHEMA,
        role="Independent Verifier",
    )
    log("Verifier verdict:", verifier_report["verdict"])

    phase("3. Assemble Walkthrough Evidence Pack")
    walkthrough_md = await agent(
        f"""Read `.agents/skills/evidence-pack/SKILL.md` and write `.evidence/latest/walkthrough.md`
using `scripts/evidence/render-walkthrough.ts` conventions from these verified inputs:

Title: {BRIEF}
Branch: {check_report['branch']}
Verdict: {verifier_report['verdict']}
Check Report: {json.dumps(check_report)}
Verifier Report: {json.dumps(verifier_report)}

Return the exact file path written.""",
        schema={"type": "string"},
        role="Walkthrough Assembler",
        model="flash",
    )
    log("Walkthrough written:", walkthrough_md)

    if isinstance(OPS_DIR, str) and OPS_DIR.strip():
        pending_dir = os.path.join(os.path.expanduser(OPS_DIR.strip()), "inbox", "pending")
        if os.path.isdir(pending_dir):
            card_id = f"delivery-{datetime.now(timezone.utc).strftime('%Y%m%d-%H%M%S')}"
            card = {
                "id": card_id,
                "createdAt": datetime.now(timezone.utc).isoformat(),
                "outcome": "delivery",
                "urgency": "high" if verifier_report["verdict"] == "BLOCKED" else "normal",
                "title": f"Review {check_report['branch']}: {BRIEF[:70]}",
                "twoSentenceSummary": verifier_report["summary"],
                "evidenceArtifactPath": walkthrough_md,
                "branch": check_report["branch"],
                "highRiskHunks": verifier_report["highRiskHunks"],
                "interviewBrief": [
                    f"{qa['question']} -> {qa['answer']}"
                    for qa in verifier_report["interviewQa"][:3]
                ],
                "options": [
                    {
                        "id": "approve",
                        "label": "Approve & open PR",
                        "description": "Checks and verifier passed; push branch and open PR.",
                        "recommended": verifier_report["verdict"] == "READY FOR REVIEW",
                    },
                    {
                        "id": "modify",
                        "label": "Request changes",
                        "description": "Address verifier findings before opening PR.",
                        "recommended": verifier_report["verdict"] == "BLOCKED",
                    },
                ],
            }
            card_path = os.path.join(pending_dir, f"{card_id}.json")
            with open(card_path, "w", encoding="utf-8") as fh:
                json.dump(card, fh, indent=2)
                fh.write("\n")
            log("Decision Card written:", card_path)

    return {
        "verdict": verifier_report["verdict"],
        "walkthrough": walkthrough_md,
        "findings": verifier_report["findings"],
    }


result = await with_budget(
    run, max_tokens=MAX_TOKENS, max_agents=6, max_seconds=MAX_SECONDS
)
log("Delivery workflow finished:", result["verdict"], "tokens:", tokens_used()["total_tokens"])
