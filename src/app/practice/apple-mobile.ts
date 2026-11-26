/** The parts of `navigator` that tell an iPhone or iPad apart. */
export type DeviceHints = Readonly<{
  userAgent: string;
  maxTouchPoints: number;
}>;

/**
 * Whether this is an iPhone or iPad, where Web Audio can be muted by the
 * silent switch. iPadOS asks for desktop sites by default and then reports
 * itself as a Mac, so a "Macintosh" with a touch screen counts too (no Mac
 * has one).
 */
export function isAppleMobile({
  userAgent,
  maxTouchPoints,
}: DeviceHints): boolean {
  if (/\b(iPhone|iPad|iPod)\b/.test(userAgent)) return true;
  return /\bMacintosh\b/.test(userAgent) && maxTouchPoints > 1;
}
