type Props = Readonly<{
  className?: string;
}>;

/**
 * Circle radius inside the 64×64 viewBox. Staying inside the 32-unit half-width
 * leaves anti-aliasing margin on every side so fractional DPI scaling never
 * clips the circle flat at the viewport edge.
 */
export const SONOPHILE_LOGO_CIRCLE_RADIUS = 30;

/**
 * Vector "S" mark centered mathematically at (32, 32) inside the 64×64 viewBox.
 * Drawn as a path rather than <text> so it renders identically across OSes,
 * browsers and favicon sizes without falling back to system fonts.
 */
export const SONOPHILE_LOGO_PATH_D =
  "M30.32 15.06 C26.50 15.41 23.56 16.92 21.70 19.48 C19.81 22.07 19.74 26.87 21.54 29.54 C22.50 30.95 24.59 32.49 26.42 33.15 C26.59 33.21 26.97 33.35 27.27 33.46 C28.07 33.74 29.34 34.10 30.15 34.28 C31.16 34.51 33.00 34.99 34.21 35.37 C36.24 36.00 37.39 36.92 38.16 38.57 C39.08 40.52 38.68 43.09 37.25 44.44 C35.47 46.12 31.82 46.44 29.26 45.13 C27.54 44.26 26.11 42.63 24.79 40.07 C24.04 38.62 23.15 37.99 21.82 37.99 C19.61 37.99 18.74 40.08 19.90 42.59 C22.27 47.72 30.25 50.32 37.50 48.33 C40.94 47.39 43.87 44.36 44.45 41.17 C45.26 36.67 43.10 32.60 39.00 30.89 C38.23 30.57 37.78 30.42 35.45 29.73 C34.55 29.47 33.82 29.27 33.09 29.11 C29.25 28.27 27.04 26.90 26.29 24.90 C26.01 24.16 26.03 21.96 26.33 21.22 C27.12 19.19 28.73 18.15 31.32 18.00 C34.85 17.79 36.22 18.64 38.19 22.32 C39.48 24.71 40.30 25.39 41.82 25.31 C44.74 25.16 45.20 21.92 42.71 19.06 C40.64 16.70 37.66 15.37 33.71 15.06 C32.69 14.98 31.26 14.98 30.32 15.06 Z";

/**
 * Sonophile brand mark: a white "S" inside a circular sage-green badge
 * (#aedcb3). Decorative when paired with the visible "Sonophile" wordmark.
 */
export function SonophileLogo({ className = "size-7 shrink-0" }: Props) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 64 64"
      className={className}
      fill="none"
    >
      <circle cx="32" cy="32" r={SONOPHILE_LOGO_CIRCLE_RADIUS} fill="#aedcb3" />
      <path fill="#ffffff" d={SONOPHILE_LOGO_PATH_D} />
    </svg>
  );
}
