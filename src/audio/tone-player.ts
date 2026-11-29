import type { Timeline } from "@/theory";
import { preferPlaybackAudioSession } from "./audio-session";
import { INSTRUMENTS, type InstrumentId } from "./instruments";
import { midiToToneNote } from "./midi-note";
import type { Player, PlayerState } from "./player";
import { scheduleTimeline, timelineSeconds } from "./schedule";
import { createStateStore } from "./state-store";
import {
  type AudioContextLike,
  loadToneAdapter,
  type ToneAdapter,
  type Voice,
} from "./tone-adapter";

/** Headroom so the first note is never scheduled in the past. */
export const START_DELAY_SECONDS = 0.05;

/** Fade on stop: long enough to avoid a click, short enough to feel instant. */
export const STOP_FADE_SECONDS = 0.05;

/**
 * Extra wall-clock grace after a timeline should have ended before assuming
 * the audio clock stalled (for example after a silent OS interruption).
 */
export const PLAYBACK_WATCHDOG_GRACE_SECONDS = 0.5;

/** What the player needs from the browser and Tone.js, replaceable in tests. */
export type TonePlayerDependencies = Readonly<{
  loadTone: () => Promise<ToneAdapter>;
  createAudioContext: () => AudioContextLike;
  navigator: object;
  afterWallClock?: (seconds: number, callback: () => void) => () => void;
}>;

function wallClockTimeout(seconds: number, callback: () => void): () => void {
  const id = globalThis.setTimeout(callback, Math.ceil(seconds * 1000));
  return () => {
    globalThis.clearTimeout(id);
  };
}

function browserDependencies(): TonePlayerDependencies {
  return {
    loadTone: loadToneAdapter,
    createAudioContext: () => new AudioContext(),
    navigator: globalThis.navigator,
    afterWallClock: wallClockTimeout,
  };
}

type Playback = {
  voice: Voice;
  finish: () => void;
  cancelTimer: () => void;
  cancelWatchdog: () => void;
  unsubscribeState: () => void;
};

/**
 * A Player backed by Tone.js and the instrument's samples. Creating one does
 * nothing in the browser yet, so it is safe during server rendering: audio
 * starts at the first load() or play(), which must come from a tap or click.
 */
export function createTonePlayer(
  instrumentId: InstrumentId,
  dependencies: TonePlayerDependencies = browserDependencies(),
): Player {
  const instrument = INSTRUMENTS[instrumentId];
  const afterWallClock = dependencies.afterWallClock ?? wallClockTimeout;
  const state = createStateStore<PlayerState>("idle");
  let tone: ToneAdapter | undefined;
  let loading: Promise<ToneAdapter> | undefined;
  let current: Playback | undefined;
  let ringing: Voice | undefined;
  // Bumped by every play() and stop(), so a play() that is still waiting for
  // loading knows whether it has been overtaken and must not start.
  let generation = 0;

  function load(): Promise<ToneAdapter> {
    if (loading !== undefined) return loading;
    state.set("loading");

    // Synchronous, so it still runs inside the user's tap: iPhone Safari only
    // lets audio start there, and awaiting the import first would lose it.
    let context: AudioContextLike;
    try {
      preferPlaybackAudioSession(dependencies.navigator);
      context = dependencies.createAudioContext();
    } catch (error) {
      state.set("error");
      return Promise.reject(error);
    }
    // If the browser refuses, adapter.start() below tries again and reports it.
    context.resume().catch(() => undefined);

    loading = (async () => {
      let contextClosed = false;
      const closeContext = () => {
        if (contextClosed) return;
        contextClosed = true;
        context.close().catch(() => undefined);
      };
      try {
        const adapter = await dependencies.loadTone();
        if (!adapter.useContext(context)) {
          closeContext();
        }
        await adapter.start();
        await adapter.loadSamples(instrument);
        tone = adapter;
        state.set("ready");
        return adapter;
      } catch (error) {
        // Close any AudioContext we allocated so repeated retries do not leak
        // hardware audio contexts.
        closeContext();
        // Let a later load() retry from scratch.
        loading = undefined;
        state.set("error");
        throw error;
      }
    })();
    return loading;
  }

  // Ends the current playback early: fade it out and resolve its play().
  function stopCurrent(): void {
    ringing?.fadeOutAndDispose(STOP_FADE_SECONDS);
    ringing = undefined;
    if (current === undefined) return;
    current.cancelTimer();
    current.cancelWatchdog();
    current.unsubscribeState();
    current.voice.fadeOutAndDispose(STOP_FADE_SECONDS);
    current.finish();
    current = undefined;
  }

  async function play(timeline: Timeline, bpm: number): Promise<void> {
    // Work out the notes first, so a bad tempo fails before anything loads.
    const notes = scheduleTimeline(timeline, bpm);
    const totalSeconds = timelineSeconds(timeline, bpm);
    const ticket = ++generation;

    const adapter = tone ?? (await load());
    if (ticket !== generation) return;

    // iPhone suspends audio when the phone locks or another app takes the
    // sound, and only a tap may resume it. play() is normally called from a
    // tap, and once loaded nothing above awaits, so this still runs inside
    // it. Resuming a running clock does nothing.
    const resuming = adapter.start();

    stopCurrent();
    const voice = adapter.createVoice(instrument);
    const startAt = adapter.now() + START_DELAY_SECONDS;
    for (const note of notes) {
      voice.play(
        midiToToneNote(note.midi),
        startAt + note.startSeconds,
        note.durationSeconds,
      );
    }
    state.set("playing");

    await new Promise<void>((resolve) => {
      const duration = START_DELAY_SECONDS + totalSeconds;
      const abortIfCurrent = () => {
        if (current !== playback) return;
        stopCurrent();
        state.set("ready");
      };
      const playback: Playback = {
        voice,
        finish: resolve,
        cancelTimer: adapter.after(duration, () => {
          if (current !== playback) return;
          playback.cancelWatchdog();
          playback.unsubscribeState();
          // Finished: the last notes may still be in their release, so keep
          // the voice until the next play() or stop() fades it.
          current = undefined;
          ringing = voice;
          state.set("ready");
          resolve();
        }),
        cancelWatchdog: afterWallClock(
          duration + PLAYBACK_WATCHDOG_GRACE_SECONDS,
          abortIfCurrent,
        ),
        unsubscribeState: adapter.onStateChange(() => {
          if (!adapter.isRunning()) abortIfCurrent();
        }),
      };
      current = playback;
      // If resuming fails while the audio clock is not running, Tone's audio
      // timer will never fire, so end playback instead of hanging forever.
      resuming.catch(() => {
        if (!adapter.isRunning()) abortIfCurrent();
      });
    });
  }

  function stop(): void {
    generation += 1;
    const wasPlaying = current !== undefined;
    stopCurrent();
    if (wasPlaying) state.set("ready");
  }

  return {
    instrument: instrumentId,
    getState: state.get,
    subscribe: state.subscribe,
    load: async () => {
      await load();
    },
    play,
    stop,
  };
}
