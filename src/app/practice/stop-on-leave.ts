import type { Player } from "@/audio";

/** The page's window and document, or stand-ins for them in tests. */
export type Page = Readonly<{
  window: EventTarget;
  document: EventTarget & Readonly<{ visibilityState: string }>;
}>;

/**
 * Stops the player whenever the page is left or hidden, so a phrase never
 * plays on where no one can see the question. Returns a function that stops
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
  player: Pick<Player, "stop">,
  { window, document }: Page,
): () => void {
  const stop = () => player.stop();
  const stopIfHidden = () => {
    if (document.visibilityState === "hidden") player.stop();
  };
  window.addEventListener("pagehide", stop);
  document.addEventListener("visibilitychange", stopIfHidden);
  return () => {
    window.removeEventListener("pagehide", stop);
    document.removeEventListener("visibilitychange", stopIfHidden);
  };
}
