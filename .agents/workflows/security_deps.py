"""Bounded Security & Supply-Chain outcome workflow."""

import json
import os
import subprocess
from datetime import datetime, timezone

MAX_TOKENS = int(args.get("max_tokens", 250_000))
MAX_AGENTS = int(args.get("max_agents", 5))
MAX_SECONDS = int(args.get("max_seconds", 600))
OPS_DIR = str(args.get("ops_dir", "../sonophile-ops"))

SCAN_SCHEMA = {
    "type": "object",
    "properties": {
        "prodVulnerabilityCount": {"type": "integer"},
        "auditSummary": {"type": "string"},
        "dependabotBranches": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["prodVulnerabilityCount", "auditSummary", "dependabotBranches"],
}

PR_CHECK_SCHEMA = {
    "type": "object",
    "properties": {
        "branch": {"type": "string"},
        "allPassed": {"type": "boolean"},
        "summary": {"type": "string"},
    },
    "required": ["branch", "allPassed", "summary"],
}

SYNTHESIS_SCHEMA = {
    "type": "object",
    "properties": {
        "status": {"type": "string", "enum": ["ok", "warn", "fail"]},
        "needsDecision": {"type": "boolean"},
        "urgency": {"type": "string", "enum": ["low", "normal", "high", "critical"]},
        "summary": {"type": "string"},
        "findings": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["status", "needsDecision", "urgency", "summary", "findings"],
}


def _record_ops(ops_dir: str, status: str, note: str, card: dict | None) -> None:
    root = os.path.expanduser(ops_dir.strip())
    ops_cli = os.path.join(root, "bin", "ops.py")
    if os.path.isfile(ops_cli):
        subprocess.run(
            ["python3", ops_cli, "--ops-dir", root, "outcome-record", "security-deps", status, "--note", note],
            check=False,
        )
    if card is not None:
        pending_dir = os.path.join(root, "inbox", "pending")
        if os.path.isdir(pending_dir):
            out_path = os.path.join(pending_dir, f"{card['id']}.json")
            with open(out_path, "w", encoding="utf-8") as fh:
                json.dump(card, fh, indent=2)
                fh.write("\n")


async def run(_scope):
    phase("1. Audit Production Dependencies & Dependabot Branches")
    scan = await agent(
        """Run read-only supply-chain checks:
1. `pnpm audit --prod --json` (or `node ~/.cache/node/corepack/v1/pnpm/12.21.0/bin/pnpm.mjs audit --prod --json`)
2. `git branch -r --list 'origin/dependabot/*'`
3. Inspect `docs/security.md` summary if needed.
Return prodVulnerabilityCount, a concise auditSummary, and up to 2 remote dependabotBranches.""",
        schema=SCAN_SCHEMA,
        role="Dependency Auditor",
        model="flash",
    )

    branch_results = []
    branches = scan["dependabotBranches"][:2]
    if branches:
        phase("2. Verify Dependabot Branches in Isolated Workspaces")
        branch_results = await parallel(
            branches,
            lambda br: agent(
                f"""Checkout `{br}` in this isolated branch workspace and verify:
`pnpm install --frozen-lockfile && pnpm lint && pnpm format:check && pnpm typecheck && pnpm test && pnpm build`
Do NOT push or merge anything. Report whether all checks passed.""",
                schema=PR_CHECK_SCHEMA,
                role=f"Verify {br}",
                workspace="branch",
                model="flash",
            ),
        )

    phase("3. Synthesize Security & Dependency Posture")
    synthesis = await agent(
        f"""Synthesize the security & dependency audit into a batched status report.
Audit scan: {json.dumps(scan)}
Dependabot checks: {json.dumps(branch_results)}
Set needsDecision=true if prodVulnerabilityCount > 0 or if any Dependabot branch was tested or needs merge/closure review.""",
        schema=SYNTHESIS_SCHEMA,
        role="Security Synthesizer",
    )

    os.makedirs(".evidence/latest", exist_ok=True)
    report_path = ".evidence/latest/security-deps-report.md"
    with open(report_path, "w", encoding="utf-8") as fh:
        fh.write(
            "\n".join(
                [
                    "# Supply-Chain & Security Audit",
                    "",
                    f"- **Status:** {synthesis['status'].upper()}",
                    f"- **Summary:** {synthesis['summary']}",
                    "",
                    "## Findings",
                    "",
                    *([f"- {item}" for item in synthesis["findings"]] or ["- None."]),
                    "",
                ]
            )
        )

    card = None
    if synthesis["needsDecision"]:
        card_id = f"security-deps-{datetime.now(timezone.utc).strftime('%Y%m%d-%H%M%S')}"
        card = {
            "id": card_id,
            "createdAt": datetime.now(timezone.utc).isoformat(),
            "outcome": "security-deps",
            "urgency": synthesis["urgency"],
            "title": "Review weekly dependency & security rollup",
            "twoSentenceSummary": synthesis["summary"],
            "evidenceArtifactPath": report_path,
            "highRiskHunks": [],
            "interviewBrief": synthesis["findings"][:3] or [scan["auditSummary"]],
            "options": [
                {
                    "id": "approve",
                    "label": "Approve rollup actions",
                    "description": "Proceed with merging/closing tested Dependabot updates per report.",
                    "recommended": synthesis["status"] == "ok",
                },
                {
                    "id": "modify",
                    "label": "Inspect / hold specific update",
                    "description": "Pin or defer a specific dependency change before merging.",
                    "recommended": synthesis["status"] != "ok",
                },
                {
                    "id": "snooze",
                    "label": "Snooze 1 week",
                    "description": "Re-evaluate on next scheduled weekly security run.",
                    "recommended": False,
                },
            ],
        }

    _record_ops(OPS_DIR, synthesis["status"], synthesis["summary"], card)
    return synthesis


result = await with_budget(
    run, max_tokens=MAX_TOKENS, max_agents=MAX_AGENTS, max_seconds=MAX_SECONDS
)
log("Security/deps outcome complete:", result["status"], "tokens:", tokens_used()["total_tokens"])
