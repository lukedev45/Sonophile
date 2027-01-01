"""Syntax and budget-guard tests for .agents/workflows/*.py."""

from __future__ import annotations

import ast
import glob
import os
import unittest

WORKFLOWS_DIR = os.path.dirname(os.path.abspath(__file__))


class TestWorkflowScripts(unittest.TestCase):
    def test_all_workflows_compile_with_top_level_await_and_use_with_budget(
        self,
    ) -> None:
        paths = sorted(
            p
            for p in glob.glob(os.path.join(WORKFLOWS_DIR, "*.py"))
            if not os.path.basename(p).startswith("test_")
        )
        self.assertGreaterEqual(len(paths), 2)
        for path in paths:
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
                f"Workflow {os.path.basename(path)} must bound execution with with_budget(...)",
            )


if __name__ == "__main__":
    unittest.main()
