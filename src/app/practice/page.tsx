import type { Metadata } from "next";
import { SESSION_LENGTH } from "@/exercises";
import { PracticeBoard } from "./practice-board";

export const metadata: Metadata = { title: "Practice" };

// Next.js requires a default export for pages, an exception to the
// named-exports convention.
export default function PracticePage() {
  return (
    <main className="mx-auto max-w-md px-4 py-10">
      <h1 className="text-3xl font-bold">Practice</h1>
      <p className="mt-2 text-gray-600">
        Pick a level. A session is {SESSION_LENGTH} questions.
      </p>
      <PracticeBoard />
    </main>
  );
}
