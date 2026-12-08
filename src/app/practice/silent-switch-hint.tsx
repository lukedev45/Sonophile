"use client";

import { useSyncExternalStore } from "react";
import { isAppleMobile } from "./apple-mobile";

// The device never changes while the page is open.
const subscribe = () => () => {};

/**
 * "No sound? Check your phone isn't on silent." on iPhone and iPad only.
 * The player already asks iOS 17 and later to play through the silent switch
 * (audio-session.ts), but earlier versions still mute. The server cannot know
 * the device, so it renders nothing and the browser decides.
 */
export function SilentSwitchHint() {
  const show = useSyncExternalStore(
    subscribe,
    () => isAppleMobile(navigator),
    () => false,
  );
  if (!show) return null;
  return (
    <p className="mt-4 text-center text-sm text-ink-muted">
      No sound? Check your phone isn’t on silent.
    </p>
  );
}
