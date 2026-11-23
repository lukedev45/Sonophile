import type { Timeline } from "@/theory";
import type { InstrumentId } from "./instruments";
import type { Player, PlayerState } from "./player";
import { createStateStore } from "./state-store";

export type FakePlayer = Player & {
  /** Every play() call, in order. */
  readonly played: ReadonlyArray<Readonly<{ timeline: Timeline; bpm: number }>>;
  /** How many times stop() was called. */
  readonly stops: number;
  /** Ends the current playback as if it had played to the end. */
  finish(): void;
};

/**
 * A Player that makes no sound and records what it was asked to play, for
 * tests of code that plays things (the lab page now, exercises in Phase 2).
 * Playback lasts until finish(), stop() or the next play().
 */
export function createFakePlayer(
  instrument: InstrumentId = "piano",
): FakePlayer {
  const state = createStateStore<PlayerState>("idle");
  const played: Array<{ timeline: Timeline; bpm: number }> = [];
  let stops = 0;
  let resolveCurrent: (() => void) | undefined;

  function end(next: PlayerState): void {
    resolveCurrent?.();
    resolveCurrent = undefined;
    state.set(next);
  }

  return {
    instrument,
    played,
    get stops() {
      return stops;
    },
    getState: state.get,
    subscribe: state.subscribe,
    load: async () => {
      if (state.get() === "idle") state.set("ready");
    },
    play: (timeline, bpm) => {
      resolveCurrent?.();
      played.push({ timeline, bpm });
      state.set("playing");
      return new Promise<void>((resolve) => {
        resolveCurrent = resolve;
      });
    },
    stop: () => {
      stops += 1;
      if (resolveCurrent !== undefined) end("ready");
    },
    finish: () => {
      if (resolveCurrent !== undefined) end("ready");
    },
  };
}
