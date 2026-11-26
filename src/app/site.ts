import type { Metadata } from "next";

// What the site says about itself. The landing page and the metadata share
// this text, so they cannot drift apart. Luke approves the wording.

/** What Sonophile does, in one line. */
export const TAGLINE =
  "Hear a key, then name each note of a short melody by its scale degree.";

/** For search results and link previews: under 160 characters. */
export const SITE_DESCRIPTION = `Ear training for musicians. ${TAGLINE} Short exercises, free, no account needed.`;

/**
 * The root layout's metadata. A page sets only its own title, such as
 * "Practice", and the template adds the site's name.
 */
export const siteMetadata: Metadata = {
  title: { default: "Sonophile", template: "%s · Sonophile" },
  description: SITE_DESCRIPTION,
};
