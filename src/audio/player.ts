import type { Timeline } from "@/theory";
import type { InstrumentId } from "./instruments";

/**
 * - idle: nothing loaded yet
 * - loading: fetching Tone.js and the samples
 * - ready: loaded and silent
 * - playing: a timeline is sounding
 * - error: loading failed; calling load() again retries
 */
export type PlayerState = "idle" | "loading" | "ready" | "playing" | "error";

/** Plays timelines on one instrument. Code outside src/audio/ uses only this. */
export interface Player {
  readonly instrument: InstrumentId;
  getState(): PlayerState;
  /** Calls `listener` on every state change; returns an unsubscribe function. */
  subscribe(listener: () => void): () => void;
  /** Loads Tone.js and the samples. Safe to call more than once. */
  load(): Promise<void>;
  /**
   * Stops anything already playing, then plays the timeline at `bpm`. Loads
   * first if needed. Resolves when the timeline finishes or is stopped.
   */
  play(timeline: Timeline, bpm: number): Promise<void>;
  /** Stops playback at once, with a very short fade so nothing clicks. */
  stop(): void;
}
