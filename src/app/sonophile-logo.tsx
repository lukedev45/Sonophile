type Props = Readonly<{
  className?: string;
}>;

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
      <circle cx="32" cy="32" r="32" fill="#aedcb3" />
      <text
        x="32"
        y="45"
        textAnchor="middle"
        fill="#ffffff"
        fontFamily="Georgia, ui-serif, serif"
        fontSize="40"
        fontWeight="700"
      >
        S
      </text>
    </svg>
  );
}
