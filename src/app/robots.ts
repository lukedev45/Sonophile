import type { MetadataRoute } from "next";
import { SITE_URL } from "./site";

// Next.js requires a default export for robots.ts, an exception to the
// named-exports convention.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/lab", "/account", "/api/"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
