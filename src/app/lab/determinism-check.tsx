"use client";

import { useState } from "react";
import { checkMelodyGoldens, checkProgressionGoldens } from "@/theory";

type GoldenCheckRow = Readonly<{
  name: string;
  actual: string;
  expected: string;
  pass: boolean;
}>;

/**
 * Runs the melody and progression generators' golden cases in this browser and
 * shows whether each gives exactly the locked output. Questions are
 * regenerated on the server from their seed, so every browser must agree with
 * Node.
 */
export function DeterminismCheck() {
  const [results, setResults] = useState<readonly GoldenCheckRow[]>();
  const [problem, setProblem] = useState<string>();
  const [browser, setBrowser] = useState<string>();

  const run = () => {
    setProblem(undefined);
    setBrowser(navigator.userAgent);
    try {
      setResults([...checkMelodyGoldens(), ...checkProgressionGoldens()]);
    } catch (error) {
      setResults(undefined);
      setProblem(error instanceof Error ? error.message : String(error));
    }
  };

  const passed = results?.every((result) => result.pass);

  return (
    <section className="mt-10 border-t border-border pt-6">
      <h2 className="text-xl font-semibold">Determinism self-check</h2>
      <p className="mt-1 text-sm text-ink-muted">
        Generates every golden melody and progression in this browser and
        compares it with the output locked in the tests.
      </p>
      <button
        type="button"
        className="mt-3 rounded border border-border-strong bg-surface px-4 py-2 text-ink hover:bg-surface-subtle"
        onClick={run}
      >
        Run self-check
      </button>

      {problem !== undefined && (
        <p className="mt-3 font-semibold text-danger-ink" role="alert">
          FAIL: {problem}
        </p>
      )}
      {results !== undefined && (
        <div className="mt-3">
          <p
            className={`font-semibold ${passed ? "text-success-ink" : "text-danger-ink"}`}
            role="status"
          >
            {passed ? "PASS" : "FAIL"}:{" "}
            {results.filter((result) => result.pass).length} of {results.length}{" "}
            golden cases match
          </p>
          <p className="mt-1 break-all text-xs text-ink-muted">{browser}</p>
          <ul className="mt-2 font-mono text-xs">
            {results.map((result) => (
              <li
                key={result.name}
                className={result.pass ? "" : "text-danger-ink"}
              >
                {result.pass ? "✓" : "✗"} {result.name}: {result.actual}
                {result.pass ? "" : ` (expected ${result.expected})`}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
