// Button styles shared by the practice screens. Every button is at least
// 44 px tall, the smallest comfortable thumb target. touch-manipulation turns
// off double-tap zoom, so quick taps on a phone are taps, not zooms.

const base =
  "inline-flex min-h-11 touch-manipulation items-center justify-center rounded-lg px-4 py-2 font-medium disabled:cursor-not-allowed disabled:opacity-40";

export const primaryButton = `${base} bg-black text-white`;

export const secondaryButton = `${base} border border-gray-400 bg-white`;
