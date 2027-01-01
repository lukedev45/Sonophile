"""Unit and contract tests for .agents/hooks governance scripts."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import unittest

HOOKS_DIR = os.path.dirname(os.path.abspath(__file__))
AGENTS_DIR = os.path.dirname(HOOKS_DIR)
REPO_ROOT = os.path.dirname(AGENTS_DIR)

sys.path.insert(0, HOOKS_DIR)
import guard_commands  # noqa: E402
import guard_edits  # noqa: E402


class TestHookManifest(unittest.TestCase):
    def test_hooks_json_is_valid_and_references_existing_scripts(self) -> None:
        manifest_path = os.path.join(AGENTS_DIR, "hooks.json")
        with open(manifest_path, encoding="utf-8") as fh:
            data = json.load(fh)

        self.assertIn("sonophile-governance-guards", data)
        pre_tool = data["sonophile-governance-guards"]["PreToolUse"]
        self.assertEqual(len(pre_tool), 2)
        for group in pre_tool:
            for hook in group["hooks"]:
                cmd_parts = hook["command"].split()
                script_rel = cmd_parts[-1]
                script_abs = os.path.normpath(os.path.join(AGENTS_DIR, script_rel))
                self.assertTrue(
                    os.path.isfile(script_abs),
                    f"Missing hook script: {script_abs}",
                )


class TestGuardEdits(unittest.TestCase):
    def _payload(self, path: str, cwd: str = REPO_ROOT) -> dict:
        return {
            "cwd": cwd,
            "workspacePaths": [REPO_ROOT],
            "toolCall": {"id": "t1", "name": "edit_file", "args": {"Path": path}},
        }

    def test_allows_regular_source_files(self) -> None:
        for path in ("src/app/page.tsx", "scripts/evidence/schema.ts", "README.md"):
            res = guard_edits.evaluate_edit(self._payload(path))
            self.assertEqual(res["decision"], "allow", path)

    def test_blocks_protected_files_including_traversal(self) -> None:
        protected = [
            "AGENTS.md",
            "CLAUDE.md",
            ".agents/hooks.json",
            ".agents/hooks/guard_edits.py",
            ".github/workflows/ci.yml",
            "src/theory/spec-cases.test.ts",
            "src/../AGENTS.md",
            os.path.join(REPO_ROOT, "src/theory/spec-cases.test.ts"),
        ]
        for path in protected:
            res = guard_edits.evaluate_edit(self._payload(path))
            self.assertEqual(res["decision"], "force_ask", path)
            self.assertIn("reason", res)

    def test_subprocess_contract(self) -> None:
        proc = subprocess.run(
            [sys.executable, os.path.join(HOOKS_DIR, "guard_edits.py")],
            input=json.dumps(self._payload("AGENTS.md")),
            text=True,
            capture_output=True,
            check=True,
        )
        out = json.loads(proc.stdout)
        self.assertEqual(out["decision"], "force_ask")


class TestGuardCommands(unittest.TestCase):
    def _payload(self, cmd: str) -> dict:
        return {
            "cwd": REPO_ROOT,
            "workspacePaths": [REPO_ROOT],
            "toolCall": {
                "id": "t2",
                "name": "run_command",
                "args": {"CommandLine": cmd},
            },
        }

    def test_allows_safe_commands_and_feature_branch_commits(self) -> None:
        safe_cases = [
            ("pnpm lint && pnpm test", "feat/x"),
            ("cat AGENTS.md && wc -l AGENTS.md", "main"),
            ("python3 -m unittest discover -s .agents -p 'test_*.py'", "feat/x"),
            ("terraform -chdir=infra fmt -check -recursive", "feat/x"),
            ("terraform -chdir=infra validate", "feat/x"),
            ("aws logs tail /sonophile/app --region eu-north-1 --since 30m", "feat/x"),
            ("git commit -m 'feat: add evidence pack'", "feat/x"),
            ("git push -u origin feat/x", "feat/x"),
            ("git push -n origin feat/x", "feat/x"),
            ("git checkout -b feat/new && git commit -m 'init'", "main"),
        ]
        for cmd, branch in safe_cases:
            res = guard_commands.evaluate_command(self._payload(cmd), current_branch=branch)
            self.assertEqual(res["decision"], "allow", f"{cmd} on {branch}: {res}")

    def test_denies_main_commits_pushes_and_no_verify(self) -> None:
        denied = [
            ("git commit -m 'oops'", "main"),
            ("git push", "main"),
            ("git push origin main", "feat/x"),
            ("git push origin HEAD:main", "feat/x"),
            ("git push origin HEAD:refs/heads/main", "feat/x"),
            ("git commit --no-verify -m 'skip'", "feat/x"),
            ("git commit -anm 'skip'", "feat/x"),
            ("git push --no-verify origin feat/x", "feat/x"),
            ("git checkout main && git commit -m 'oops'", "feat/x"),
        ]
        for cmd, branch in denied:
            res = guard_commands.evaluate_command(self._payload(cmd), current_branch=branch)
            self.assertEqual(res["decision"], "deny", f"{cmd} on {branch}: {res}")

    def test_denies_mutating_terraform_and_aws_commands(self) -> None:
        denied = [
            "terraform -chdir=infra apply",
            "terraform destroy -auto-approve",
            "terraform state rm aws_instance.web",
            "aws ssm send-command --document-name Sonophile-Deploy",
            "aws ssm put-parameter --name /sonophile/prod/FOO --value bar",
            "aws ssm get-parameter --name /sonophile/prod/DATABASE_URL --with-decryption",
            "aws s3 rm s3://bucket/key",
            "aws ec2 terminate-instances --instance-ids i-123",
        ]
        for cmd in denied:
            res = guard_commands.evaluate_command(self._payload(cmd), current_branch="feat/x")
            self.assertEqual(res["decision"], "deny", f"{cmd}: {res}")

    def test_force_asks_shell_writes_to_protected_files(self) -> None:
        for cmd in (
            "echo '# oops' >> AGENTS.md",
            "rm src/theory/spec-cases.test.ts",
            "sed -i 's/a/b/' .github/workflows/ci.yml",
        ):
            res = guard_commands.evaluate_command(self._payload(cmd), current_branch="feat/x")
            self.assertEqual(res["decision"], "force_ask", f"{cmd}: {res}")

    def test_subprocess_contract(self) -> None:
        proc = subprocess.run(
            [sys.executable, os.path.join(HOOKS_DIR, "guard_commands.py")],
            input=json.dumps(self._payload("terraform -chdir=infra apply")),
            text=True,
            capture_output=True,
            check=True,
        )
        out = json.loads(proc.stdout)
        self.assertEqual(out["decision"], "deny")


if __name__ == "__main__":
    unittest.main()
