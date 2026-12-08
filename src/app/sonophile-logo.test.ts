import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  SONOPHILE_LOGO_CIRCLE_RADIUS,
  SONOPHILE_LOGO_PATH_D,
} from "./sonophile-logo";

const ICON_SVG_PATH = path.resolve(import.meta.dirname, "icon.svg");

describe("Sonophile brand mark and favicon", () => {
  it("keeps the circle inset from the 64×64 viewBox so edges never clip", () => {
    expect(SONOPHILE_LOGO_CIRCLE_RADIUS).toBeLessThan(32);
    expect(SONOPHILE_LOGO_CIRCLE_RADIUS).toBeGreaterThanOrEqual(28);
  });

  it("matches icon.svg exactly with a vector path and no font-dependent <text>", () => {
    const iconSvg = readFileSync(ICON_SVG_PATH, "utf8");
    expect(iconSvg).toContain('viewBox="0 0 64 64"');
    expect(iconSvg).toContain(
      `<circle cx="32" cy="32" r="${SONOPHILE_LOGO_CIRCLE_RADIUS}" fill="#aedcb3" />`,
    );
    expect(iconSvg).toContain(`d="${SONOPHILE_LOGO_PATH_D}"`);
    expect(iconSvg).not.toContain("<text");
  });
});
