"""Bounded UX Friction & Accessibility Guardian outcome workflow."""

import json
import os
import subprocess
from datetime import datetime, timezone

MAX_TOKENS = int(args.get("max_tokens", 300_000))
MAX_AGENTS = int(args.get("max_agents", 5))
MAX_SECONDS = int(args.get("max_seconds", 900))
OPS_DIR = str(args.get("ops_dir", "../sonophile-ops"))

CAPTURE_SCHEMA = {
    "type": "object",
    "properties": {
        "matrixRan": {"type": "boolean"},
        "totalCaptures": {"type": "integer"},
        "blockingViolations": {"type": "integer"},
        "unverifiedReason": {"type": "string"},
        "notes": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["matrixRan", "totalCaptures", "blockingViolations", "unverifiedReason", "notes"],
}

AUDIT_SCHEMA = {
    "type": "object",
    "properties": {
        "status": {"type": "string", "enum": ["ok", "warn", "fail", "skipped"]},
        "needsDecision": {"type": "boolean"},
        "urgency": {"type": "string", "enum": ["low", "normal", "high", "critical"]},
        "summary": {"type": "string"},
        "findings": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["status", "needsDecision", "urgency", "summary", "findings"],
}


def _ops_cli(ops_dir: str) -> tuple[str, str | None]:
    root = os.path.expanduser(ops_dir.strip())
    cli = os.path.join(root, "bin", "ops.py")
    return root, cli if os.path.isfile(cli) else None


async def run(_scope):
    root, ops_cli = _ops_cli(OPS_DIR)
    lock_acquired = False
    if ops_cli is not None:
        proc = subprocess.run(
            ["python3", ops_cli, "--ops-dir", root, "lock-acquire", "postgres-5432", "ux-guardian"],
            check=False,
        )
        lock_acquired = proc.returncode == 0

    try:
        phase("1. Capture Visual & Accessibility Matrix")
        capture = await agent(
            """In an isolated share workspace, run `EVIDENCE_COLLECT_ONLY=1 pnpm evidence:visual`
(using `node ~/.cache/node/corepack/v1/pnpm/12.21.0/bin/pnpm.mjs` if needed).
If PostgreSQL 5432 or Chromium is unavailable, do NOT fake results — set matrixRan=false and explain in unverifiedReason.
Otherwise inspect `.evidence/latest/visual-matrix-*.json` and report counts.""",
            schema=CAPTURE_SCHEMA,
            role="Visual Matrix Runner",
            workspace="share",
            model="flash",
        )

        phase("2. Review Accessibility & UX Friction")
        audit = await agent(
            f"""Read `.agents/skills/evidence-pack/SKILL.md` and evaluate this UX/a11y run:
{json.dumps(capture, indent=2)}
Check `src/app/` routes and `e2e/theme.spec.ts` / `e2e/accessibility.spec.ts` if needed without weakening ADR 0039 CSP or static pre-rendering.
Set needsDecision=true only if blockingViolations > 0 or concrete UX friction warrants a follow-up PR.""",
            schema=AUDIT_SCHEMA,
            role="UX Guardian Reviewer",
        )
    finally:
        if lock_acquired and ops_cli is not None:
            subprocess.run(
                ["python3", ops_cli, "--ops-dir", root, "lock-release", "postgres-5432", "--owner", "ux-guardian"],
                check=False,
            )

    os.makedirs(".evidence/latest", exist_ok=True)
    report_path = ".evidence/latest/ux-guardian-report.md"
    with open(report_path, "w", encoding="utf-8") as fh:
        fh.write(
            "\n".join(
                [
                    "# UX Friction & Accessibility Guardian",
                    "",
                    f"- **Status:** {audit['status'].upper()}",
                    f"- **Summary:** {audit['summary']}",
                    f"- **Matrix ran:** {capture['matrixRan']} (captures={capture['totalCaptures']}, blocking={capture['blockingViolations']})",
                    "",
                    "## Findings",
                    "",
                    *([f"- {item}" for item in audit["findings"]] or ["- None."]),
                    "",
                ]
            )
        )

    if ops_cli is not None:
        subprocess.run(
            ["python3", ops_cli, "--ops-dir", root, "outcome-record", "ux-guardian", audit["status"], "--note", audit["summary"]],
            check=False,
        )

    if audit["needsDecision"]:
        pending_dir = os.path.join(root, "inbox", "pending")
        if os.path.isdir(pending_dir):
            card_id = f"ux-guardian-{datetime.now(timezone.utc).strftime('%Y%m%d-%H%M%S')}"
            card = {
                "id": card_id,
                "createdAt": datetime.now(timezone.utc).isoformat(),
                "outcome": "ux-guardian",
                "urgency": audit["urgency"],
                "title": "Review UX & WCAG 2.2 AA guardian findings",
                "twoSentenceSummary": audit["summary"],
                "evidenceArtifactPath": report_path,
                "highRiskHunks": [],
                "interviewBrief": audit["findings"][:3] or [audit["summary"]],
                "options": [
                    {
                        "id": "approve",
                        "label": "Open targeted UI fix PR",
                        "description": "Address flagged WCAG/UX friction while preserving static prerendering.",
                        "recommended": True,
                    },
                    {
                        "id": "snooze",
                        "label": "Snooze",
                        "description": "Defer non-blocking polish to next cycle.",
                        "recommended": False,
                    },
                ],
            }
            with open(os.path.join(pending_dir, f"{card_id}.json"), "w", encoding="utf-8") as fh:
                json.dump(card, fh, indent=2)
                fh.write("\n")

    return audit


result = await with_budget(
    run, max_tokens=MAX_TOKENS, max_agents=MAX_AGENTS, max_seconds=MAX_SECONDS
)
log("UX guardian complete:", result["status"], "tokens:", tokens_used()["total_tokens"])
