"""Syntax, inventory, and budget-guard tests for .agents/workflows/*.py."""

from __future__ import annotations

import ast
import glob
import os
import re
import unittest

WORKFLOWS_DIR = os.path.dirname(os.path.abspath(__file__))
EXPECTED_WORKFLOWS = {
    "deliver.py",
    "rule_pruner.py",
    "security_deps.py",
    "ux_guardian.py",
    "musicality_audit.py",
    "ops_readiness.py",
}
MAX_TOKENS_RE = re.compile(
    r'MAX_TOKENS\s*=\s*int\(args\.get\("max_tokens",\s*([0-9_]+)\)\)'
)


class TestWorkflowScripts(unittest.TestCase):
    def test_all_expected_workflows_exist_compile_and_use_with_budget(
        self,
    ) -> None:
        paths = sorted(
            p
            for p in glob.glob(os.path.join(WORKFLOWS_DIR, "*.py"))
            if not os.path.basename(p).startswith("test_")
        )
        found_names = {os.path.basename(p) for p in paths}
        self.assertEqual(found_names, EXPECTED_WORKFLOWS)

        for path in paths:
            name = os.path.basename(path)
            with open(path, encoding="utf-8") as fh:
                source = fh.read()
            compile(
                source,
                path,
                "exec",
                flags=ast.PyCF_ALLOW_TOP_LEVEL_AWAIT,
            )
            self.assertIn(
                "with_budget(",
                source,
                f"Workflow {name} must bound execution with with_budget(...)",
            )
            match = MAX_TOKENS_RE.search(source)
            self.assertIsNotNone(
                match,
                f"Workflow {name} must declare MAX_TOKENS default",
            )
            default_budget = int(match.group(1).replace("_", ""))
            self.assertGreaterEqual(
                default_budget,
                500_000,
                f"Workflow {name} default max_tokens ({default_budget}) must be >= 500,000 to cover cache_read_tokens",
            )


if __name__ == "__main__":
    unittest.main()
