import { ImageResponse } from "next/og";
import { TAGLINE } from "./site";
import {
  SONOPHILE_LOGO_CIRCLE_RADIUS,
  SONOPHILE_LOGO_PATH_D,
} from "./sonophile-logo";

export const alt = "Sonophile — Ear training for musicians";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const PILLS = [
  "Scale degrees 1–7",
  "Chords I–vi",
  "6 modes",
  "Free · No account needed",
] as const;

// Next.js requires a default export for opengraph-image.tsx, an exception to
// the named-exports convention.
export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        width: "100%",
        height: "100%",
        padding: "72px 80px",
        backgroundColor: "#fcf9f0",
        color: "#1c2232",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "24px" }}>
        <svg
          width="88"
          height="88"
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <circle
            cx="32"
            cy="32"
            r={SONOPHILE_LOGO_CIRCLE_RADIUS}
            fill="#aedcb3"
          />
          <path fill="#ffffff" d={SONOPHILE_LOGO_PATH_D} />
        </svg>
        <div
          style={{
            display: "flex",
            fontSize: 64,
            fontWeight: 700,
            letterSpacing: "-0.02em",
          }}
        >
          Sonophile
        </div>
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "20px",
          maxWidth: "960px",
        }}
      >
        <div
          style={{
            display: "flex",
            fontSize: 28,
            fontWeight: 600,
            color: "#356e40",
            letterSpacing: "0.02em",
            textTransform: "uppercase",
          }}
        >
          Ear training for musicians
        </div>
        <div
          style={{
            display: "flex",
            fontSize: 44,
            lineHeight: 1.25,
            fontWeight: 600,
            color: "#1c2232",
          }}
        >
          {TAGLINE}
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "14px" }}>
        {PILLS.map((label) => (
          <div
            key={label}
            style={{
              display: "flex",
              alignItems: "center",
              padding: "12px 22px",
              borderRadius: "9999px",
              backgroundColor: "#f5efe3",
              border: "2px solid #ddd5c6",
              fontSize: 22,
              fontWeight: 600,
              color: "#364057",
            }}
          >
            {label}
          </div>
        ))}
      </div>
    </div>,
    size,
  );
}
