import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LEVELS } from "@/exercises";
import { LevelGate } from "../level-gate";
import { levelEntry, levelTitle } from "../level-list";

type Params = { levelId: string };
type Props = Readonly<{ params: Promise<Params> }>;

// Every level's page is built ahead of time; any other id is a 404.
export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  return LEVELS.map((level) => ({ levelId: level.id }));
}

/** "Major melody 3: All seven · Sonophile", "Chords 3: Adding ii · Sonophile". */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const entry = levelEntry((await params).levelId);
  return entry === undefined ? {} : { title: levelTitle(entry) };
}

// Next.js requires a default export for pages, an exception to the
// named-exports convention.
export default async function LevelPage({ params }: Props) {
  const { levelId } = await params;
  const entry = levelEntry(levelId);
  if (entry === undefined) notFound();
  // The key gives each level a fresh exercise, so moving to the next level
  // never carries over the last one's session.
  return <LevelGate key={levelId} entry={entry} />;
}
