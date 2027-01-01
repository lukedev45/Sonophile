#!/usr/bin/env python3
"""PreToolUse hook guarding protected governance and specification files."""

from __future__ import annotations

import json
import os
import posixpath
import sys
from typing import Any

PROTECTED_EXACT = frozenset(
    {
        "AGENTS.md",
        "CLAUDE.md",
        ".agents/hooks.json",
        "src/theory/spec-cases.test.ts",
    }
)

PROTECTED_PREFIXES = (
    ".github/workflows/",
    ".agents/hooks/",
)

PATH_ARG_KEYS = ("Path", "TargetFile", "path", "file_path", "target_file")


def _extract_target_path(args: dict[str, Any]) -> str | None:
    for key in PATH_ARG_KEYS:
        value = args.get(key)
        if isinstance(value, str) and value.strip():
            return value.strip()
    return None


def _workspace_root(payload: dict[str, Any]) -> str:
    workspaces = payload.get("workspacePaths")
    if isinstance(workspaces, list) and workspaces:
        first = workspaces[0]
        if isinstance(first, str) and first.strip():
            return os.path.normpath(os.path.abspath(first.strip()))
    cwd = payload.get("cwd")
    if isinstance(cwd, str) and cwd.strip():
        return os.path.normpath(os.path.abspath(cwd.strip()))
    return os.path.normpath(os.getcwd())


def _to_repo_relative_posix(target: str, cwd: str, root: str) -> str:
    if os.path.isabs(target):
        resolved = os.path.normpath(target)
    else:
        resolved = os.path.normpath(os.path.join(cwd, target))
    rel = os.path.relpath(resolved, root)
    return posixpath.normpath(rel.replace(os.sep, "/"))


def is_protected_path(rel_posix: str) -> bool:
    """Return True if the repo-relative POSIX path requires human approval."""
    if rel_posix in PROTECTED_EXACT:
        return True
    return any(rel_posix.startswith(prefix) for prefix in PROTECTED_PREFIXES)


def evaluate_edit(payload: dict[str, Any]) -> dict[str, str]:
    """Evaluate a PreToolUse payload for edit/write tools."""
    tool_call = payload.get("toolCall")
    if not isinstance(tool_call, dict):
        return {"decision": "allow"}
    args = tool_call.get("args")
    if not isinstance(args, dict):
        return {"decision": "allow"}

    target = _extract_target_path(args)
    if target is None:
        return {"decision": "allow"}

    root = _workspace_root(payload)
    raw_cwd = payload.get("cwd")
    cwd = (
        os.path.normpath(os.path.abspath(raw_cwd.strip()))
        if isinstance(raw_cwd, str) and raw_cwd.strip()
        else root
    )
    rel_posix = _to_repo_relative_posix(target, cwd, root)

    if is_protected_path(rel_posix):
        return {
            "decision": "force_ask",
            "reason": (
                f"Protected governance/spec file '{rel_posix}' requires explicit "
                "approval from Luke (never edited autonomously)."
            ),
        }
    return {"decision": "allow"}


def main() -> int:
    try:
        raw = sys.stdin.read()
        payload = json.loads(raw) if raw.strip() else {}
        result = evaluate_edit(payload if isinstance(payload, dict) else {})
    except Exception:
        result = {"decision": "allow"}
    sys.stdout.write(json.dumps(result) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
