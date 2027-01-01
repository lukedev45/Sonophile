"""Bounded Musical Pedagogy & Generator Quality outcome workflow."""

import json
import os
import subprocess
from datetime import datetime, timezone

MAX_TOKENS = int(args.get("max_tokens", 150_000))
MAX_AGENTS = int(args.get("max_agents", 4))
MAX_SECONDS = int(args.get("max_seconds", 600))
SEEDS = int(args.get("seeds", 10_000))
OPS_DIR = str(args.get("ops_dir", "../sonophile-ops"))

RUN_SCHEMA = {
    "type": "object",
    "properties": {
        "specTestsPassed": {"type": "boolean"},
        "tonalCrosscheckPassed": {"type": "boolean"},
        "levelCount": {"type": "integer"},
        "anomalyCount": {"type": "integer"},
        "summary": {"type": "string"},
        "anomalies": {"type": "array", "items": {"type": "string"}},
    },
    "required": [
        "specTestsPassed",
        "tonalCrosscheckPassed",
        "levelCount",
        "anomalyCount",
        "summary",
        "anomalies",
    ],
}

REVIEW_SCHEMA = {
    "type": "object",
    "properties": {
        "status": {"type": "string", "enum": ["ok", "warn", "fail"]},
        "needsDecision": {"type": "boolean"},
        "urgency": {"type": "string", "enum": ["low", "normal", "high", "critical"]},
        "summary": {"type": "string"},
        "recommendations": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["status", "needsDecision", "urgency", "summary", "recommendations"],
}


async def run(_scope):
    phase("1. Run Deterministic 10,000-Seed Audit & Spec Tests")
    audit_run = await agent(
        f"""Load `.agents/skills/music-theory/SKILL.md` and run read-only verification:
1. `pnpm evidence:musicality -- --seeds={SEEDS} --out=.evidence/latest/musicality-audit.json`
2. `npx vitest run src/theory/spec-cases.test.ts test/crosscheck/tonal.test.ts`
(Use `node ~/.cache/node/corepack/v1/pnpm/12.21.0/bin/pnpm.mjs` if `pnpm` is not in PATH.)
Never edit `src/theory/spec-cases.test.ts`. Summarize counts and any anomalies.""",
        schema=RUN_SCHEMA,
        role="Musicality Audit Runner",
        model="flash",
    )

    phase("2. Evaluate Pedagogical & Generator Health")
    review = await agent(
        f"""Evaluate the {SEEDS}-seed musicality audit results across all {audit_run['levelCount']} levels:
{json.dumps(audit_run, indent=2)}
Set needsDecision=true only if specTestsPassed/tonalCrosscheckPassed is false or anomalies require Luke's attention.""",
        schema=REVIEW_SCHEMA,
        role="Pedagogy Reviewer",
    )

    os.makedirs(".evidence/latest", exist_ok=True)
    report_path = ".evidence/latest/musicality-audit-report.md"
    with open(report_path, "w", encoding="utf-8") as fh:
        fh.write(
            "\n".join(
                [
                    "# Musicality & Generator Quality Audit",
                    "",
                    f"- **Status:** {review['status'].upper()}",
                    f"- **Seeds per level:** {SEEDS}",
                    f"- **Levels checked:** {audit_run['levelCount']}",
                    f"- **Anomalies:** {audit_run['anomalyCount']}",
                    f"- **Summary:** {review['summary']}",
                    "",
                    "## Recommendations",
                    "",
                    *([f"- {item}" for item in review["recommendations"]] or ["- None."]),
                    "",
                ]
            )
        )

    root = os.path.expanduser(OPS_DIR.strip())
    ops_cli = os.path.join(root, "bin", "ops.py")
    if os.path.isfile(ops_cli):
        subprocess.run(
            ["python3", ops_cli, "--ops-dir", root, "outcome-record", "musicality-audit", review["status"], "--note", review["summary"]],
            check=False,
        )

    if review["needsDecision"]:
        pending_dir = os.path.join(root, "inbox", "pending")
        if os.path.isdir(pending_dir):
            card_id = f"musicality-audit-{datetime.now(timezone.utc).strftime('%Y%m%d-%H%M%S')}"
            card = {
                "id": card_id,
                "createdAt": datetime.now(timezone.utc).isoformat(),
                "outcome": "musicality-audit",
                "urgency": review["urgency"],
                "title": "Review musicality & generator statistical anomaly",
                "twoSentenceSummary": review["summary"],
                "evidenceArtifactPath": report_path,
                "highRiskHunks": [],
                "interviewBrief": review["recommendations"][:3] or [review["summary"]],
                "options": [
                    {
                        "id": "approve",
                        "label": "Open generator fix PR",
                        "description": "Bump generator version, fix anomaly, and regenerate goldens.",
                        "recommended": True,
                    },
                    {
                        "id": "modify",
                        "label": "Review before bumping version",
                        "description": "Inspect seed samples in .evidence/latest/musicality-audit.json first.",
                        "recommended": False,
                    },
                ],
            }
            with open(os.path.join(pending_dir, f"{card_id}.json"), "w", encoding="utf-8") as fh:
                json.dump(card, fh, indent=2)
                fh.write("\n")

    return review


result = await with_budget(
    run, max_tokens=MAX_TOKENS, max_agents=MAX_AGENTS, max_seconds=MAX_SECONDS
)
log("Musicality audit complete:", result["status"], "tokens:", tokens_used()["total_tokens"])
