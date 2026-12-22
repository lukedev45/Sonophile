import type { Metadata } from "next";

// What the site says about itself. The landing page and the metadata share
// this text, so they cannot drift apart. Luke approves the wording.

/** Canonical production site origin for metadata, robots and sitemap. */
export const SITE_URL = "https://sonophile.co.uk";

/** What Sonophile does, in one line. */
export const TAGLINE =
  "Hear a key, then name each note or chord by its scale degree or roman numeral.";

/** For search results and link previews: under 160 characters. */
export const SITE_DESCRIPTION = `Ear training for musicians. ${TAGLINE} Short exercises, free, no account needed.`;

/**
 * The root layout's metadata. A page sets only its own title, such as
 * "Practice", and the template adds the site's name.
 */
export const siteMetadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Sonophile", template: "%s · Sonophile" },
  description: SITE_DESCRIPTION,
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "Sonophile",
    title: "Sonophile",
    description: SITE_DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: "Sonophile",
    description: SITE_DESCRIPTION,
  },
};
