import type { Instrument } from "./instruments";

/** What the player needs from the AudioContext it creates during a tap. */
export type AudioContextLike = Readonly<{
  resume(): Promise<void>;
  close(): Promise<void>;
}>;

/** One playback's notes, which can be faded out and thrown away as a group. */
export interface Voice {
  /** Plays a note (a Tone.js note name) at an audio-clock time, in seconds. */
  play(note: string, atSeconds: number, durationSeconds: number): void;
  /**
   * Fades everything this voice is playing, or has scheduled, to silence over
   * `fadeSeconds`, then frees it. Notes scheduled but not yet started never
   * sound.
   */
  fadeOutAndDispose(fadeSeconds: number): void;
}

/**
 * The few things the player needs from Tone.js. The player depends on this
 * interface rather than on Tone.js itself, so its logic is tested with a fake
 * and no test needs a real audio context.
 */
export interface ToneAdapter {
  /**
   * Hands Tone.js an AudioContext created during the user's tap. Returns false
   * when this browser's context cannot be used (see below), in which case
   * Tone.js should create its own.
   */
  useContext(context: AudioContextLike): boolean;
  /** Starts (resumes) Tone.js's audio context. */
  start(): Promise<void>;
  /** Downloads and decodes the instrument's samples. */
  loadSamples(instrument: Instrument): Promise<void>;
  /** A new voice playing the loaded samples. */
  createVoice(instrument: Instrument): Voice;
  /** The audio clock's current time, in seconds. */
  now(): number;
  /** Whether the underlying AudioContext clock is currently running. */
  isRunning(): boolean;
  /**
   * Calls `listener` whenever the AudioContext changes state (such as being
   * suspended or interrupted by the OS). Returns an unsubscribe function.
   */
  onStateChange(listener: () => void): () => void;
  /**
   * Calls `callback` after `seconds` on Tone.js's clock, which follows the
   * audio clock. Returns a function that cancels it.
   */
  after(seconds: number, callback: () => void): () => void;
}

// Tone.js keeps one active AudioContext across all players in the tab.
// Installing a new context on a second player would orphan previously decoded
// ToneAudioBuffers, so only the first tap installs its context and later
// players close theirs and share it.
let sharedContextInstalled = false;

/**
 * Loads Tone.js and wraps it as a ToneAdapter. Tone.js is only ever loaded by
 * this dynamic import, so it is never part of a page's initial JavaScript and
 * never runs on the server.
 */
export async function loadToneAdapter(): Promise<ToneAdapter> {
  const Tone = await import("tone");
  let buffers: InstanceType<typeof Tone.ToneAudioBuffers> | undefined;

  return {
    useContext(context) {
      // Tone.js 15.1 throws on Firefox when given a native AudioContext,
      // because Firefox's AudioListener lacks the positionX family of
      // parameters that Tone.js wraps (Tone.js issue #1457). Detect that and
      // let Tone.js create its own context instead; Firefox allows that
      // context to start after the tap without the iOS restrictions.
      if (
        sharedContextInstalled ||
        !(context instanceof AudioContext) ||
        !("positionX" in context.listener)
      ) {
        return false;
      }
      Tone.setContext(context);
      sharedContextInstalled = true;
      return true;
    },

    start: () => Tone.start(),

    async loadSamples(instrument) {
      if (buffers !== undefined) return;
      await new Promise<void>((resolve, reject) => {
        const loading = new Tone.ToneAudioBuffers({
          urls: { ...instrument.samples },
          baseUrl: instrument.baseUrl,
          onload: () => {
            buffers = loading;
            resolve();
          },
          onerror: (error) => {
            loading.dispose();
            reject(error);
          },
        });
      });
    },

    createVoice(instrument) {
      const loaded = buffers;
      if (loaded === undefined) {
        throw new Error("Samples must be loaded before creating a voice");
      }
      // A fresh sampler per playback, sharing the decoded buffers, routed
      // through its own gain so that stopping one playback cannot touch the
      // next one.
      const urls = Object.fromEntries(
        Object.keys(instrument.samples).map((note) => [note, loaded.get(note)]),
      );
      const gain = new Tone.Gain(1).toDestination();
      const sampler = new Tone.Sampler({
        urls,
        release: instrument.releaseSeconds,
        volume: instrument.volumeDb,
      }).connect(gain);
      let disposed = false;
      const dispose = () => {
        if (disposed) return;
        disposed = true;
        sampler.dispose();
        gain.dispose();
      };

      return {
        play(note, atSeconds, durationSeconds) {
          sampler.triggerAttackRelease(note, durationSeconds, atSeconds);
        },
        fadeOutAndDispose(fadeSeconds) {
          // If the context is not running, nothing is sounding and Tone's
          // clock is paused, so release and free the nodes immediately.
          if (Tone.getContext().state !== "running") {
            sampler.releaseAll();
            dispose();
            return;
          }
          gain.gain.rampTo(0, fadeSeconds);
          // Wall-clock timer so nodes are still freed if the context suspends
          // before the fade finishes.
          globalThis.setTimeout(
            dispose,
            Math.ceil((fadeSeconds + 0.05) * 1000),
          );
        },
      };
    },

    now: () => Tone.now(),

    isRunning: () => Tone.getContext().state === "running",

    onStateChange(listener) {
      const context = Tone.getContext();
      context.on("statechange", listener);
      return () => {
        context.off("statechange", listener);
      };
    },

    after(seconds, callback) {
      const context = Tone.getContext();
      const id = context.setTimeout(callback, seconds);
      return () => {
        context.clearTimeout(id);
      };
    },
  };
}
