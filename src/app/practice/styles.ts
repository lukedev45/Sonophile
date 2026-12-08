// Button styles shared by the practice screens. Every button is at least
// 44 px tall, the smallest comfortable thumb target. touch-manipulation turns
// off double-tap zoom, so quick taps on a phone are taps, not zooms.

const base =
  "inline-flex min-h-11 touch-manipulation items-center justify-center rounded-lg px-4 py-2 font-medium disabled:cursor-not-allowed disabled:opacity-40";

export const primaryButton = `${base} bg-accent text-accent-ink hover:bg-accent-hover`;

export const secondaryButton = `${base} border border-border-strong bg-surface text-ink hover:bg-surface-subtle`;
