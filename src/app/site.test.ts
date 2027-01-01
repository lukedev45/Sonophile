import { describe, expect, it } from "vitest";
import { SITE_DESCRIPTION, SITE_URL, siteMetadata, TAGLINE } from "./site";

describe("the site's metadata", () => {
  it("replaces the placeholder description with one built on the tagline", () => {
    expect(SITE_DESCRIPTION).not.toMatch(/professionals/i);
    expect(SITE_DESCRIPTION).toContain(TAGLINE);
    expect(siteMetadata.description).toBe(SITE_DESCRIPTION);
  });

  // Search engines cut descriptions at about 160 characters.
  it("keeps the description short enough to show whole", () => {
    expect(SITE_DESCRIPTION.length).toBeLessThanOrEqual(160);
  });

  it("titles pages as 'Page · Sonophile', and the home page 'Sonophile'", () => {
    expect(siteMetadata.title).toEqual({
      default: "Sonophile",
      template: "%s · Sonophile",
    });
  });

  it("sets canonical metadataBase, Open Graph and Twitter card metadata", () => {
    expect(SITE_URL).toBe("https://sonophile.co.uk");
    expect(siteMetadata.metadataBase?.toString()).toBe(`${SITE_URL}/`);
    expect(siteMetadata.openGraph).toEqual({
      type: "website",
      url: SITE_URL,
      siteName: "Sonophile",
      title: "Sonophile",
      description: SITE_DESCRIPTION,
    });
    expect(siteMetadata.twitter).toEqual({
      card: "summary_large_image",
      title: "Sonophile",
      description: SITE_DESCRIPTION,
    });
  });
});
