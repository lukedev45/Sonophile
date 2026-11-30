import type { Metadata } from "next";
import Link from "next/link";
import { SESSION_LENGTH } from "@/exercises";
import { noteCount, PLAYABLE_SKILLS } from "./level-list";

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
      <div className="mt-8 grid gap-8">
        {PLAYABLE_SKILLS.map((skill) => (
          <section key={skill.id} aria-labelledby={skill.id}>
            <h2 id={skill.id} className="text-xl font-semibold">
              {skill.name}
            </h2>
            <ol className="mt-3 grid gap-2">
              {skill.levels.map((level, index) => (
                <li key={level.id}>
                  <Link
                    href={`/practice/${level.id}`}
                    className="flex min-h-11 items-baseline justify-between gap-3 rounded-lg border border-gray-300 px-4 py-3 hover:bg-gray-50"
                  >
                    <span>
                      <span className="font-semibold">Level {index + 1}</span>
                      <span className="text-gray-700"> · {level.name}</span>
                    </span>
                    <span className="shrink-0 text-sm text-gray-500">
                      {noteCount(level)}
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </main>
  );
}
