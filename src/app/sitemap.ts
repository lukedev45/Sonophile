import type { MetadataRoute } from "next";
import { LEVELS, SKILLS } from "@/exercises";
import { SITE_URL } from "./site";

// Next.js requires a default export for sitemap.ts, an exception to the
// named-exports convention.
export default function sitemap(): MetadataRoute.Sitemap {
  const staticPaths = ["/", "/practice", "/stats", "/privacy", "/sign-in"];
  const levelPaths = LEVELS.map((level) => `/practice/${level.id}`);
  const reviewPaths = SKILLS.map((skill) => `/practice/review/${skill.id}`);

  return [...staticPaths, ...levelPaths, ...reviewPaths].map((path) => ({
    url: `${SITE_URL}${path}`,
  }));
}
