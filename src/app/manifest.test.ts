import { describe, expect, it } from "vitest";
import manifest from "./manifest";
import { SITE_DESCRIPTION } from "./site";

describe("manifest", () => {
  it("exposes standalone install metadata and SVG + 192/512/maskable PNG icons", () => {
    expect(manifest()).toEqual({
      name: "Sonophile",
      short_name: "Sonophile",
      description: SITE_DESCRIPTION,
      start_url: "/",
      scope: "/",
      display: "standalone",
      background_color: "#fcf9f0",
      theme_color: "#356e40",
      icons: [
        { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
        {
          src: "/pwa-icon/192",
          sizes: "192x192",
          type: "image/png",
          purpose: "any",
        },
        {
          src: "/pwa-icon/512",
          sizes: "512x512",
          type: "image/png",
          purpose: "any",
        },
        {
          src: "/pwa-icon/512-maskable",
          sizes: "512x512",
          type: "image/png",
          purpose: "maskable",
        },
      ],
    });
  });
});
