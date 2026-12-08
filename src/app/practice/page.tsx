import type { Metadata } from "next";
import { SESSION_LENGTH } from "@/exercises";
import { PASS_SCORE_PERCENT } from "@/learning";
import { PracticeBoard } from "./practice-board";

export const metadata: Metadata = { title: "Practice" };

// Next.js requires a default export for pages, an exception to the
// named-exports convention.
export default function PracticePage() {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto max-w-5xl px-4 py-10"
    >
      <h1 className="text-3xl font-bold">Practice</h1>
      <p className="mt-2 text-ink-muted">
        Work through each skill in order. A session is {SESSION_LENGTH}{" "}
        questions; score {PASS_SCORE_PERCENT}% or more to unlock the next level.
      </p>
      <PracticeBoard />
    </main>
  );
}
