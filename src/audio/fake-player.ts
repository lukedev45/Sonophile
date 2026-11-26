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

export type FakePlayerOptions = Readonly<{
  /**
   * End each playback by itself, just after it starts, as if it had played
   * to the end. For test builds of the app, where nothing calls finish().
   */
  finishesItself?: boolean;
}>;

/**
 * A Player that makes no sound and records what it was asked to play, for
 * tests of code that plays things, and for test builds of the app. Playback
 * lasts until finish(), stop() or the next play(), or, with finishesItself,
 * until just after it starts.
 */
export function createFakePlayer(
  instrument: InstrumentId = "piano",
  { finishesItself = false }: FakePlayerOptions = {},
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
        if (!finishesItself) return;
        // Ends this playback only: a later play() has its own timer.
        setTimeout(() => {
          if (resolveCurrent === resolve) end("ready");
        }, 0);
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
