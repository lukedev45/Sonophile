/** The page's window and document, or stand-ins for them in tests. */
export type Page = Readonly<{
  window: EventTarget;
  document: EventTarget & Readonly<{ visibilityState: string }>;
}>;

/**
 * Calls `onLeave` whenever the page is left or hidden, so a phrase never
 * plays on where no one can see the page. Returns a function that stops
 * listening.
 *
 * - pagehide: closing the tab, or going to another site (including into the
 *   browser's back-forward cache).
 * - visibilitychange to hidden: another tab or app, or the phone locking.
 *   Locking also suspends audio on iPhone; stopping ends the playback, so
 *   answers and replays are on when the person comes back, and a replay tap
 *   resumes the sound.
 */
export function stopWhenPageIsLeft(
  onLeave: () => void,
  { window, document }: Page,
): () => void {
  const leave = () => onLeave();
  const leaveIfHidden = () => {
    if (document.visibilityState === "hidden") onLeave();
  };
  window.addEventListener("pagehide", leave);
  document.addEventListener("visibilitychange", leaveIfHidden);
  return () => {
    window.removeEventListener("pagehide", leave);
    document.removeEventListener("visibilitychange", leaveIfHidden);
  };
}
