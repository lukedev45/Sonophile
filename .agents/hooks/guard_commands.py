#!/usr/bin/env python3
"""PreToolUse hook guarding run_command against unsafe git, AWS, TF, and rule edits."""

from __future__ import annotations

import json
import os
import re
import shlex
import subprocess
import sys
from typing import Any

PROTECTED_PATHS_RE = re.compile(
    r"(?:^|[\s'\"/])("
    r"AGENTS\.md|"
    r"CLAUDE\.md|"
    r"\.github/workflows(?:/[^\s'\"]*)?|"
    r"\.agents/hooks\.json|"
    r"\.agents/hooks(?:/[^\s'\"]*)?|"
    r"src/theory/spec-cases\.test\.ts"
    r")(?:$|[\s'\"])"
)

WRITE_INTENT_RE = re.compile(
    r"(?:>>?|\|\s*tee\b|\bsed\s+-i\b|\bperl\s+-i\b|\brm\b|\bmv\b|\bcp\b|"
    r"\btruncate\b|\bchmod\b|\bchown\b|\btouch\b|\bgit\s+checkout\s+--\b|"
    r"\bgit\s+restore\b)"
)

TERR_MUTATING_SUBCOMMANDS = frozenset(
    {"apply", "destroy", "import", "taint", "untaint", "force-unlock"}
)
TERR_MUTATING_STATE_ACTIONS = frozenset(
    {"rm", "mv", "push", "replace-provider"}
)

AWS_MUTATING_PREFIXES = (
    "put-",
    "delete-",
    "create-",
    "update-",
    "modify-",
    "remove-",
    "terminate-",
    "run-",
    "start-",
    "stop-",
    "reboot-",
    "send-",
    "restore-",
    "publish-",
    "revoke-",
    "authorize-",
    "attach-",
    "detach-",
    "associate-",
    "disassociate-",
    "register-",
    "deregister-",
    "tag-",
    "untag-",
    "set-",
    "enable-",
    "disable-",
    "import-",
    "batch-delete-",
    "execute-",
    "cancel-",
    "reset-",
    "rotate-",
    "schedule-",
    "allocate-",
    "release-",
    "request-",
    "accept-",
    "reject-",
    "confirm-",
)

AWS_S3_MUTATING_OPS = frozenset({"cp", "mv", "rm", "sync", "mb", "rb"})
AWS_GLOBAL_VALUE_FLAGS = frozenset(
    {
        "--region",
        "--profile",
        "--output",
        "--query",
        "--endpoint-url",
        "--ca-bundle",
        "--color",
        "--cli-read-timeout",
        "--cli-connect-timeout",
    }
)


def _extract_command(args: dict[str, Any]) -> str | None:
    for key in ("CommandLine", "command", "cmd"):
        val = args.get(key)
        if isinstance(val, str) and val.strip():
            return val
    return None


def _split_shell_segments(command: str) -> list[str]:
    """Split a shell command on &&, ||, ;, and newlines outside quotes."""
    segments: list[str] = []
    buf: list[str] = []
    quote: str | None = None
    escaped = False
    i = 0
    n = len(command)

    while i < n:
        ch = command[i]
        if escaped:
            buf.append(ch)
            escaped = False
            i += 1
            continue
        if ch == "\\" and quote != "'":
            buf.append(ch)
            escaped = True
            i += 1
            continue
        if quote is not None:
            buf.append(ch)
            if ch == quote:
                quote = None
            i += 1
            continue
        if ch in ("'", '"'):
            quote = ch
            buf.append(ch)
            i += 1
            continue
        if ch in (";", "\n"):
            seg = "".join(buf).strip()
            if seg:
                segments.append(seg)
            buf = []
            i += 1
            continue
        if ch in ("&", "|") and i + 1 < n and command[i + 1] == ch:
            seg = "".join(buf).strip()
            if seg:
                segments.append(seg)
            buf = []
            i += 2
            continue
        buf.append(ch)
        i += 1

    tail = "".join(buf).strip()
    if tail:
        segments.append(tail)
    return segments


def _tokenize(segment: str) -> list[str]:
    try:
        return shlex.split(segment)
    except ValueError:
        return segment.split()


def _detect_git_branch(cwd: str) -> str | None:
    try:
        proc = subprocess.run(
            ["git", "-C", cwd, "rev-parse", "--abbrev-ref", "HEAD"],
            capture_output=True,
            text=True,
            timeout=2,
            check=False,
        )
        if proc.returncode == 0:
            name = proc.stdout.strip()
            return name if name else None
    except Exception:
        return None
    return None


def _strip_leading_env_and_wrappers(tokens: list[str]) -> list[str]:
    i = 0
    while i < len(tokens):
        tok = tokens[i]
        if tok in ("sudo", "command", "env", "time", "nohup"):
            i += 1
            continue
        if "=" in tok and not tok.startswith("-") and tok.split("=", 1)[0].isidentifier():
            i += 1
            continue
        break
    return tokens[i:]


def _update_simulated_branch(tokens: list[str], branch: str | None) -> str | None:
    if len(tokens) < 2 or tokens[0] != "git":
        return branch
    idx = 1
    while idx < len(tokens) and tokens[idx].startswith("-"):
        if tokens[idx] in ("-C", "-c", "--git-dir", "--work-tree") and idx + 1 < len(tokens):
            idx += 2
        else:
            idx += 1
    if idx >= len(tokens):
        return branch
    sub = tokens[idx]
    rest = tokens[idx + 1 :]

    if sub == "checkout":
        for j, arg in enumerate(rest):
            if arg in ("-b", "-B") and j + 1 < len(rest):
                return rest[j + 1]
            if not arg.startswith("-") and arg != "--":
                return arg
    elif sub == "switch":
        for j, arg in enumerate(rest):
            if arg in ("-c", "-C") and j + 1 < len(rest):
                return rest[j + 1]
            if not arg.startswith("-"):
                return arg
    return branch


def _check_git_segment(tokens: list[str], branch: str | None) -> str | None:
    if not tokens or tokens[0] != "git":
        return None
    idx = 1
    while idx < len(tokens) and tokens[idx].startswith("-"):
        if tokens[idx] in ("-C", "-c", "--git-dir", "--work-tree") and idx + 1 < len(tokens):
            idx += 2
        else:
            idx += 1
    if idx >= len(tokens):
        return None

    sub = tokens[idx]
    rest = tokens[idx + 1 :]

    if sub in ("commit", "push") and "--no-verify" in rest:
        return f"Blocked: 'git {sub} --no-verify' bypasses required checks."

    if sub == "commit":
        for arg in rest:
            if arg.startswith("-") and not arg.startswith("--") and "n" in arg[1:]:
                return "Blocked: 'git commit -n' (--no-verify) bypasses commit hooks."
        if branch == "main":
            return "Blocked: never commit directly to 'main'; create a feature branch first."

    if sub == "push":
        positionals: list[str] = []
        skip_next = False
        for arg in rest:
            if skip_next:
                skip_next = False
                continue
            if arg in ("--repo", "--receive-pack", "--exec", "-o", "--push-option"):
                skip_next = True
                continue
            if arg.startswith("-"):
                continue
            positionals.append(arg)

        # Positionals are [remote, refspec...]. Check any refspec targeting main.
        for refspec in positionals[1:]:
            target = refspec.split(":", 1)[-1].lstrip("+")
            if target in ("main", "refs/heads/main"):
                return "Blocked: pushing to 'main' is forbidden (AGENTS.md invariant 6)."

        if branch == "main":
            if len(positionals) <= 1:
                return "Blocked: bare 'git push' while on 'main' is forbidden."
            for refspec in positionals[1:]:
                if ":" not in refspec and refspec.lstrip("+") == "HEAD":
                    return "Blocked: pushing HEAD while on 'main' is forbidden."

    return None


def _check_terraform_segment(tokens: list[str]) -> str | None:
    if not tokens or os.path.basename(tokens[0]) != "terraform":
        return None
    subcommands: list[str] = []
    for tok in tokens[1:]:
        if tok.startswith("-"):
            continue
        subcommands.append(tok)
    if not subcommands:
        return None
    first = subcommands[0]
    if first in TERR_MUTATING_SUBCOMMANDS:
        return f"Blocked: 'terraform {first}' mutates infrastructure; prepare a plan for Luke instead."
    if first == "state" and len(subcommands) > 1 and subcommands[1] in TERR_MUTATING_STATE_ACTIONS:
        return f"Blocked: 'terraform state {subcommands[1]}' mutates Terraform state."
    return None


def _check_aws_segment(tokens: list[str]) -> str | None:
    if not tokens or os.path.basename(tokens[0]) != "aws":
        return None
    positionals: list[str] = []
    skip_next = False
    has_decrypt = False
    for tok in tokens[1:]:
        if skip_next:
            skip_next = False
            continue
        if tok == "--with-decryption":
            has_decrypt = True
            continue
        if tok in AWS_GLOBAL_VALUE_FLAGS:
            skip_next = True
            continue
        if tok.startswith("-"):
            continue
        positionals.append(tok)

    if len(positionals) < 2:
        return None
    service, op = positionals[0], positionals[1]

    if service == "ssm" and has_decrypt:
        return "Blocked: reading decrypted SSM parameters violates secret handling rules."
    if service == "secretsmanager" and op in ("get-secret-value", "get-random-password"):
        return f"Blocked: 'aws secretsmanager {op}' reads secrets."
    if service == "s3" and op in AWS_S3_MUTATING_OPS:
        return f"Blocked: 'aws s3 {op}' mutates AWS S3 resources."
    if op.startswith(AWS_MUTATING_PREFIXES) or op == "invoke":
        return f"Blocked: 'aws {service} {op}' mutates or invokes AWS resources (AGENTS.md invariant 6)."
    return None


def evaluate_command(
    payload: dict[str, Any], current_branch: str | None = None
) -> dict[str, str]:
    """Evaluate a PreToolUse payload for run_command."""
    tool_call = payload.get("toolCall")
    if not isinstance(tool_call, dict):
        return {"decision": "allow"}
    args = tool_call.get("args")
    if not isinstance(args, dict):
        return {"decision": "allow"}

    command = _extract_command(args)
    if command is None:
        return {"decision": "allow"}

    segments = _split_shell_segments(command)
    needs_branch = any(
        "git" in seg and ("commit" in seg or "push" in seg) for seg in segments
    )
    branch = current_branch
    if branch is None and needs_branch:
        raw_cwd = payload.get("cwd")
        cwd = (
            raw_cwd.strip()
            if isinstance(raw_cwd, str) and raw_cwd.strip()
            else os.getcwd()
        )
        branch = _detect_git_branch(cwd)

    sim_branch = branch
    for seg in segments:
        tokens = _strip_leading_env_and_wrappers(_tokenize(seg))
        if not tokens:
            continue

        for checker in (
            lambda t: _check_git_segment(t, sim_branch),
            _check_terraform_segment,
            _check_aws_segment,
        ):
            reason = checker(tokens)
            if reason is not None:
                return {"decision": "deny", "reason": reason}

        sim_branch = _update_simulated_branch(tokens, sim_branch)

        if PROTECTED_PATHS_RE.search(seg) and WRITE_INTENT_RE.search(seg):
            return {
                "decision": "force_ask",
                "reason": (
                    "Shell command appears to modify a protected governance/spec file "
                    "and requires explicit approval from Luke."
                ),
            }

    return {"decision": "allow"}


def main() -> int:
    try:
        raw = sys.stdin.read()
        payload = json.loads(raw) if raw.strip() else {}
        result = evaluate_command(payload if isinstance(payload, dict) else {})
    except Exception:
        result = {"decision": "allow"}
    sys.stdout.write(json.dumps(result) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
