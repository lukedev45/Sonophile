/**
 * The Audio Session API (Safari since iOS 17). Not yet in TypeScript's DOM
 * types, so it is detected at runtime rather than typed.
 */
function audioSessionOf(
  navigator: object,
): Record<"type", unknown> | undefined {
  if (!("audioSession" in navigator)) return undefined;
  const session = navigator.audioSession;
  if (typeof session === "object" && session !== null && "type" in session) {
    return session;
  }
  return undefined;
}

/**
 * Asks the browser to treat this page's sound as media playback. On iPhone,
 * Web Audio is otherwise muted while the silent switch is on. This may pause
 * music playing in other apps, which is acceptable for ear training. Call it
 * before audio starts. Returns whether the browser supports it.
 */
export function preferPlaybackAudioSession(navigator: object): boolean {
  const session = audioSessionOf(navigator);
  if (session === undefined) return false;
  try {
    session.type = "playback";
    return true;
  } catch {
    return false;
  }
}
