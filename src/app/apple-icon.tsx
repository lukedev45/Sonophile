import { ImageResponse } from "next/og";
import {
  SONOPHILE_LOGO_CIRCLE_RADIUS,
  SONOPHILE_LOGO_PATH_D,
} from "./sonophile-logo";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

// Next.js requires a default export for apple-icon.tsx, an exception to the
// named-exports convention.
export default function AppleIcon() {
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: "100%",
        height: "100%",
        backgroundColor: "#fcf9f0",
      }}
    >
      <svg
        width="148"
        height="148"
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
    </div>,
    size,
  );
}
