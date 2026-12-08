import type { Metadata } from "next";
import { StatsBoard } from "./stats-board";

export const metadata: Metadata = { title: "Stats" };

// Next.js requires a default export for pages, an exception to the
// named-exports convention.
export default function StatsPage() {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto max-w-5xl px-4 py-10"
    >
      <h1 className="text-3xl font-bold">Stats</h1>
      <p className="mt-2 text-ink-muted">
        Accuracy by skill and level, weekly progress and the answers you mix up
        most often.
      </p>
      <StatsBoard />
    </main>
  );
}
