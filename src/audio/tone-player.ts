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

/** What the player needs from the browser and Tone.js, replaceable in tests. */
export type TonePlayerDependencies = Readonly<{
  loadTone: () => Promise<ToneAdapter>;
  createAudioContext: () => AudioContextLike;
  navigator: object;
}>;

function browserDependencies(): TonePlayerDependencies {
  return {
    loadTone: loadToneAdapter,
    createAudioContext: () => new AudioContext(),
    navigator: globalThis.navigator,
  };
}

type Playback = {
  voice: Voice;
  finish: () => void;
  cancelTimer: () => void;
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
      const adapter = await dependencies.loadTone();
      if (!adapter.useContext(context)) {
        context.close().catch(() => undefined);
      }
      await adapter.start();
      await adapter.loadSamples(instrument);
      tone = adapter;
      state.set("ready");
      return adapter;
    })();
    loading.catch(() => {
      // Let a later load() retry from scratch.
      loading = undefined;
      state.set("error");
    });
    return loading;
  }

  // Ends the current playback early: fade it out and resolve its play().
  function stopCurrent(): void {
    ringing?.fadeOutAndDispose(STOP_FADE_SECONDS);
    ringing = undefined;
    if (current === undefined) return;
    current.cancelTimer();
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
    // it. Resuming a running clock does nothing. If the browser refuses, the
    // notes are still scheduled and sound once audio resumes.
    adapter.start().catch(() => undefined);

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
      const playback: Playback = {
        voice,
        finish: resolve,
        cancelTimer: adapter.after(START_DELAY_SECONDS + totalSeconds, () => {
          if (current !== playback) return;
          // Finished: the last notes may still be in their release, so keep
          // the voice until the next play() or stop() fades it.
          current = undefined;
          ringing = voice;
          state.set("ready");
          resolve();
        }),
      };
      current = playback;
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
