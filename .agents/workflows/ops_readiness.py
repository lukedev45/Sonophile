"""Bounded Reliability, Cost & Runbook Readiness outcome workflow."""

import json
import os
import subprocess
from datetime import datetime, timezone

MAX_TOKENS = int(args.get("max_tokens", 150_000))
MAX_AGENTS = int(args.get("max_agents", 4))
MAX_SECONDS = int(args.get("max_seconds", 600))
OPS_DIR = str(args.get("ops_dir", "../sonophile-ops"))
OFFLINE = bool(args.get("offline", False))

PROBE_SCHEMA = {
    "type": "object",
    "properties": {
        "opsReportJsonPath": {"type": "string"},
        "liveStatus": {"type": "string"},
        "headersStatus": {"type": "string"},
        "pitrStatus": {"type": "string"},
        "pitrDueDate": {"type": "string"},
        "lineBudgetStatus": {"type": "string"},
        "terraformValidateStatus": {"type": "string"},
        "summary": {"type": "string"},
    },
    "required": [
        "opsReportJsonPath",
        "liveStatus",
        "headersStatus",
        "pitrStatus",
        "pitrDueDate",
        "lineBudgetStatus",
        "terraformValidateStatus",
        "summary",
    ],
}

SYNTHESIS_SCHEMA = {
    "type": "object",
    "properties": {
        "status": {"type": "string", "enum": ["ok", "warn", "fail"]},
        "needsDecision": {"type": "boolean"},
        "urgency": {"type": "string", "enum": ["low", "normal", "high", "critical"]},
        "summary": {"type": "string"},
        "actionItems": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["status", "needsDecision", "urgency", "summary", "actionItems"],
}


async def run(_scope):
    phase("1. Run Deterministic Ops Readiness & Credential-Free Terraform Checks")
    offline_flag = "--offline " if OFFLINE else ""
    probe = await agent(
        f"""Load `.agents/skills/aws-eu-north-1/SKILL.md` and run read-only checks (NEVER mutate AWS or run terraform apply):
1. `pnpm evidence:ops -- {offline_flag}--out=.evidence/latest/ops-readiness.json`
2. If `terraform` is installed, run `terraform -chdir=infra fmt -check -recursive && terraform -chdir=infra init -backend=false -input=false && terraform -chdir=infra validate` (otherwise report skipped).
Read `.evidence/latest/ops-readiness.json` and return exact fields.""",
        schema=PROBE_SCHEMA,
        role="Ops Readiness Runner",
        model="flash",
    )

    phase("2. Evaluate Live Health, Headers, Cost & PITR Schedule")
    synthesis = await agent(
        f"""Evaluate ops readiness from these probe results:
{json.dumps(probe, indent=2)}
Set needsDecision=true if liveStatus or headersStatus or lineBudgetStatus failed, OR if pitrStatus is 'due-soon' or 'overdue'.""",
        schema=SYNTHESIS_SCHEMA,
        role="Ops Readiness Synthesizer",
    )

    os.makedirs(".evidence/latest", exist_ok=True)
    report_path = ".evidence/latest/ops-readiness-report.md"
    with open(report_path, "w", encoding="utf-8") as fh:
        fh.write(
            "\n".join(
                [
                    "# Ops Readiness & Runbook Report",
                    "",
                    f"- **Status:** {synthesis['status'].upper()}",
                    f"- **Live health:** {probe['liveStatus']}",
                    f"- **Security headers:** {probe['headersStatus']}",
                    f"- **PITR drill:** {probe['pitrStatus']} (due {probe['pitrDueDate']})",
                    f"- **Line budgets:** {probe['lineBudgetStatus']}",
                    f"- **Terraform validate:** {probe['terraformValidateStatus']}",
                    "",
                    synthesis["summary"],
                    "",
                    "## Action Items",
                    "",
                    *([f"- {item}" for item in synthesis["actionItems"]] or ["- None."]),
                    "",
                ]
            )
        )

    root = os.path.expanduser(OPS_DIR.strip())
    ops_cli = os.path.join(root, "bin", "ops.py")
    if os.path.isfile(ops_cli):
        subprocess.run(
            ["python3", ops_cli, "--ops-dir", root, "outcome-record", "ops-readiness", synthesis["status"], "--note", synthesis["summary"]],
            check=False,
        )

    if synthesis["needsDecision"]:
        pending_dir = os.path.join(root, "inbox", "pending")
        if os.path.isdir(pending_dir):
            card_id = f"ops-readiness-{datetime.now(timezone.utc).strftime('%Y%m%d-%H%M%S')}"
            card = {
                "id": card_id,
                "createdAt": datetime.now(timezone.utc).isoformat(),
                "outcome": "ops-readiness",
                "urgency": synthesis["urgency"],
                "title": "Ops readiness / PITR drill attention required",
                "twoSentenceSummary": synthesis["summary"],
                "evidenceArtifactPath": report_path,
                "highRiskHunks": [],
                "interviewBrief": synthesis["actionItems"][:3] or [synthesis["summary"]],
                "options": [
                    {
                        "id": "approve",
                        "label": "Acknowledge & run copy-paste drill/check",
                        "description": "Execute Luke-only runbook commands from docs/runbook.md.",
                        "recommended": True,
                    },
                    {
                        "id": "snooze",
                        "label": "Snooze",
                        "description": "Defer non-critical ops item to next weekly cycle.",
                        "recommended": False,
                    },
                ],
            }
            with open(os.path.join(pending_dir, f"{card_id}.json"), "w", encoding="utf-8") as fh:
                json.dump(card, fh, indent=2)
                fh.write("\n")

    return synthesis


result = await with_budget(
    run, max_tokens=MAX_TOKENS, max_agents=MAX_AGENTS, max_seconds=MAX_SECONDS
)
log("Ops readiness complete:", result["status"], "tokens:", tokens_used()["total_tokens"])
