import { describe, expect, it } from "vitest";
import { LEVELS, SKILLS } from "@/exercises";
import { SITE_URL } from "./site";
import sitemap from "./sitemap";

describe("sitemap", () => {
  it("lists every public static, level and review route once under SITE_URL", () => {
    const entries = sitemap();
    const urls = entries.map((entry) => entry.url);

    expect(urls.length).toBe(5 + LEVELS.length + SKILLS.length);
    expect(new Set(urls).size).toBe(urls.length);
    expect(urls.every((url) => url.startsWith(`${SITE_URL}/`))).toBe(true);

    expect(urls).toContain(`${SITE_URL}/`);
    expect(urls).toContain(`${SITE_URL}/practice`);
    expect(urls).toContain(`${SITE_URL}/stats`);
    expect(urls).toContain(`${SITE_URL}/privacy`);
    expect(urls).toContain(`${SITE_URL}/sign-in`);
    expect(urls).toContain(`${SITE_URL}/practice/melody-major-1`);
    expect(urls).toContain(`${SITE_URL}/practice/review/harmony-major`);

    expect(urls.some((url) => url.includes("/lab"))).toBe(false);
    expect(urls.some((url) => url.includes("/account"))).toBe(false);
    expect(urls.some((url) => url.includes("/api/"))).toBe(false);
  });
});
