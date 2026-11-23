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
  /**
   * Calls `callback` after `seconds` on Tone.js's clock, which follows the
   * audio clock. Returns a function that cancels it.
   */
  after(seconds: number, callback: () => void): () => void;
}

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
        !(context instanceof AudioContext) ||
        !("positionX" in context.listener)
      ) {
        return false;
      }
      Tone.setContext(context);
      return true;
    },

    start: () => Tone.start(),

    async loadSamples(instrument) {
      if (buffers !== undefined) return;
      await new Promise<void>((resolve, reject) => {
        buffers = new Tone.ToneAudioBuffers({
          urls: { ...instrument.samples },
          baseUrl: instrument.baseUrl,
          onload: () => resolve(),
          onerror: (error) => reject(error),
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

      return {
        play(note, atSeconds, durationSeconds) {
          sampler.triggerAttackRelease(note, durationSeconds, atSeconds);
        },
        fadeOutAndDispose(fadeSeconds) {
          gain.gain.rampTo(0, fadeSeconds);
          Tone.getContext().setTimeout(() => {
            sampler.dispose();
            gain.dispose();
          }, fadeSeconds + 0.05);
        },
      };
    },

    now: () => Tone.now(),

    after(seconds, callback) {
      const context = Tone.getContext();
      const id = context.setTimeout(callback, seconds);
      return () => {
        context.clearTimeout(id);
      };
    },
  };
}
