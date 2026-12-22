import { describe, expect, it } from "vitest";
import robots from "./robots";
import { SITE_URL } from "./site";

describe("robots", () => {
  it("allows crawling public pages, blocks private/dev routes, and links sitemap.xml", () => {
    expect(robots()).toEqual({
      rules: {
        userAgent: "*",
        allow: "/",
        disallow: ["/lab", "/account", "/api/"],
      },
      sitemap: `${SITE_URL}/sitemap.xml`,
    });
  });
});
