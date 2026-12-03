import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SKILLS } from "@/exercises";
import { ReviewExercise } from "../../review-exercise";

type Params = { skillId: string };
type Props = Readonly<{ params: Promise<Params> }>;

// Every skill's review page is built ahead of time; any other id is a 404.
export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  return SKILLS.map((skill) => ({ skillId: skill.id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { skillId } = await params;
  const skill = SKILLS.find((candidate) => candidate.id === skillId);
  return skill === undefined ? {} : { title: `${skill.name} review` };
}

// Next.js requires a default export for pages, an exception to the
// named-exports convention.
export default async function SkillReviewPage({ params }: Props) {
  const { skillId } = await params;
  const skill = SKILLS.find((candidate) => candidate.id === skillId);
  if (skill === undefined) notFound();
  return <ReviewExercise key={skill.id} skillId={skill.id} />;
}
