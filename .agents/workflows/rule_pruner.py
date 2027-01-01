"""Bounded Rule Pruner workflow: parallel hygiene audit -> deletion proposals."""

import json
import os
from datetime import datetime, timezone

MAX_TOKENS = int(args.get("max_tokens", 250_000))
MAX_SECONDS = int(args.get("max_seconds", 600))
OPS_DIR = args.get("ops_dir")

AUDIT_SCHEMA = {
    "type": "object",
    "properties": {
        "angle": {"type": "string"},
        "issues": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "file": {"type": "string"},
                    "detail": {"type": "string"},
                    "proposedAction": {"type": "string"},
                },
                "required": ["file", "detail", "proposedAction"],
            },
        },
    },
    "required": ["angle", "issues"],
}

SYNTHESIS_SCHEMA = {
    "type": "object",
    "properties": {
        "summary": {"type": "string"},
        "deletionCandidates": {"type": "array", "items": {"type": "string"}},
        "ablationSuggested": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["summary", "deletionCandidates", "ablationSuggested"],
}

ANGLES = [
    (
        "Contradictions & Dead Paths",
        "Check AGENTS.md, CLAUDE.md, .agents/skills/*/SKILL.md, .agents/hooks.json, and docs/ for contradicting rules or references to missing files/paths.",
    ),
    (
        "Mechanical Redundancy",
        "Compare AGENTS.md and .agents/skills/*/SKILL.md against eslint.config.mjs, tsconfig.pure.json, vitest.config.mts, .github/workflows/ci.yml, and .agents/hooks.json. Flag prose duplicating mechanical checks.",
    ),
    (
        "Staleness & Line Budgets",
        "Check line counts (AGENTS.md <= 80 lines, each SKILL.md <= 100 lines) and scan for stale phase references or obsolete scaffolding.",
    ),
]


async def run(_scope):
    phase("1. Parallel Rule & Harness Audit")
    audits = await parallel(
        ANGLES,
        lambda item: agent(
            f"""Read-only audit ({item[0]}): {item[1]}
Do NOT modify any files. Return concrete file paths and deletion/consolidation proposals.""",
            schema=AUDIT_SCHEMA,
            role=item[0],
            model="flash",
        ),
    )

    phase("2. Synthesize Deletion Proposal")
    synthesis = await agent(
        f"""Read `.agents/skills/rule-pruner/SKILL.md` and synthesize these parallel audit reports
into concise deletion-first recommendations (never edit rule files directly):
{json.dumps(audits, indent=2)}""",
        schema=SYNTHESIS_SCHEMA,
        role="Rule Pruner Synthesizer",
    )

    os.makedirs(".evidence/latest", exist_ok=True)
    report_path = ".evidence/latest/rule-pruner-report.md"
    lines = [
        "# Rule Pruner Audit",
        "",
        synthesis["summary"],
        "",
        "## Deletion & Consolidation Candidates",
        "",
        *(
            [f"- {item}" for item in synthesis["deletionCandidates"]]
            or ["- None found."]
        ),
        "",
        "## Suggested A/B Ablations",
        "",
        *(
            [f"- {item}" for item in synthesis["ablationSuggested"]]
            or ["- None needed."]
        ),
        "",
    ]
    with open(report_path, "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines))

    if isinstance(OPS_DIR, str) and OPS_DIR.strip() and synthesis["deletionCandidates"]:
        pending_dir = os.path.join(os.path.expanduser(OPS_DIR.strip()), "inbox", "pending")
        if os.path.isdir(pending_dir):
            card_id = f"rule-pruner-{datetime.now(timezone.utc).strftime('%Y%m%d-%H%M%S')}"
            card = {
                "id": card_id,
                "createdAt": datetime.now(timezone.utc).isoformat(),
                "outcome": "rule-pruner",
                "urgency": "low",
                "title": f"Prune {len(synthesis['deletionCandidates'])} redundant/stale rule(s)",
                "twoSentenceSummary": synthesis["summary"],
                "evidenceArtifactPath": report_path,
                "highRiskHunks": [],
                "interviewBrief": synthesis["deletionCandidates"][:3],
                "options": [
                    {
                        "id": "approve",
                        "label": "Open pruning PR",
                        "description": "Apply proposed deletions on a feature branch with A/B ablation.",
                        "recommended": True,
                    },
                    {
                        "id": "snooze",
                        "label": "Snooze",
                        "description": "Defer rule cleanup to next cycle.",
                        "recommended": False,
                    },
                ],
            }
            with open(os.path.join(pending_dir, f"{card_id}.json"), "w", encoding="utf-8") as fh:
                json.dump(card, fh, indent=2)
                fh.write("\n")

    return synthesis


result = await with_budget(
    run, max_tokens=MAX_TOKENS, max_agents=5, max_seconds=MAX_SECONDS
)
log("Rule pruner complete. Tokens:", tokens_used()["total_tokens"])
