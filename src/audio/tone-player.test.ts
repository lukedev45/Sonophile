import { describe, expect, it } from "vitest";
import { cadenceTimeline, parseKey, scaleTimeline } from "@/theory";
import type { PlayerState } from "./player";
import type { AudioContextLike, ToneAdapter, Voice } from "./tone-adapter";
import {
  createTonePlayer,
  PLAYBACK_WATCHDOG_GRACE_SECONDS,
  START_DELAY_SECONDS,
  STOP_FADE_SECONDS,
} from "./tone-player";

const key = parseKey("C major");

type PlayedNote = { note: string; at: number; duration: number };

// A stand-in for Tone.js that records what the player asks of it. Nothing here
// touches real audio.
function fakeTone(
  options: {
    instrument?: "piano" | "electric-piano";
    acceptsContext?: boolean;
    failLoadTone?: boolean;
    failLoad?: boolean;
    /** Settles when the samples finish loading; at once if not given. */
    samples?: Promise<void>;
  } = {},
) {
  const log: string[] = [];
  const voices: Array<{ notes: PlayedNote[]; fades: number[] }> = [];
  const timers: Array<{
    seconds: number;
    callback: () => void;
    cancelled: boolean;
  }> = [];
  const watchdogs: Array<{
    seconds: number;
    callback: () => void;
    cancelled: boolean;
  }> = [];
  const stateListeners = new Set<() => void>();
  let running = true;
  let loadToneCalls = 0;
  let failStart = false;

  const loadedInstruments: string[] = [];
  const createdVoices: string[] = [];

  const adapter: ToneAdapter = {
    useContext: () => {
      log.push("useContext");
      return options.acceptsContext ?? true;
    },
    start: async () => {
      log.push("start");
      if (failStart) {
        failStart = false;
        throw new Error("The AudioContext was not allowed to start");
      }
    },
    loadSamples: async (instrument) => {
      log.push("loadSamples");
      loadedInstruments.push(instrument.id);
      if (options.failLoad) throw new Error("network down");
      await options.samples;
    },
    createVoice: (instrument) => {
      createdVoices.push(instrument.id);
      const record = { notes: [] as PlayedNote[], fades: [] as number[] };
      voices.push(record);
      const voice: Voice = {
        play: (note, at, duration) => record.notes.push({ note, at, duration }),
        fadeOutAndDispose: (seconds) => record.fades.push(seconds),
      };
      return voice;
    },
    now: () => 10,
    isRunning: () => running,
    onStateChange: (listener) => {
      stateListeners.add(listener);
      return () => {
        stateListeners.delete(listener);
      };
    },
    after: (seconds, callback) => {
      const timer = { seconds, callback, cancelled: false };
      timers.push(timer);
      return () => {
        timer.cancelled = true;
      };
    },
  };

  const context = {
    resumed: 0,
    closed: 0,
    resume: async () => {
      context.resumed += 1;
    },
    close: async () => {
      context.closed += 1;
    },
  };
  const navigator = { audioSession: { type: "auto" } };

  const player = createTonePlayer(options.instrument ?? "piano", {
    loadTone: async () => {
      loadToneCalls += 1;
      log.push("loadTone");
      if (options.failLoadTone) throw new Error("chunk failed");
      return adapter;
    },
    createAudioContext: (): AudioContextLike => {
      // The audio session must be set before audio starts.
      log.push(`createAudioContext (session ${navigator.audioSession.type})`);
      return context;
    },
    navigator,
    afterWallClock: (seconds, callback) => {
      const timer = { seconds, callback, cancelled: false };
      watchdogs.push(timer);
      return () => {
        timer.cancelled = true;
      };
    },
  });

  const states: PlayerState[] = [];
  player.subscribe(() => states.push(player.getState()));

  return {
    player,
    log,
    voices,
    timers,
    watchdogs,
    context,
    states,
    loadedInstruments,
    createdVoices,
    loadToneCalls: () => loadToneCalls,
    stateListenerCount: () => stateListeners.size,
    setRunning: (next: boolean) => {
      running = next;
      for (const listener of [...stateListeners]) listener();
    },
    /** The next start() rejects, as a browser refusing to resume would. */
    failNextStart: () => {
      failStart = true;
    },
    // Fires the most recent timer, as Tone.js's clock would at that time.
    finishLatest: () => {
      const timer = timers.at(-1);
      if (timer !== undefined && !timer.cancelled) timer.callback();
    },
    fireLatestWatchdog: () => {
      const timer = watchdogs.at(-1);
      if (timer !== undefined && !timer.cancelled) timer.callback();
    },
  };
}

describe("createTonePlayer: loading", () => {
  it("touches nothing until the first load, so it is safe to create during server rendering", () => {
    const tone = fakeTone();
    expect(tone.player.getState()).toBe("idle");
    expect(tone.log).toEqual([]);
  });

  it("creates the audio context during the tap, before Tone.js has loaded", async () => {
    const tone = fakeTone();
    const loading = tone.player.load();
    // Synchronous part, still inside the tap: the context exists and the
    // import of Tone.js has begun, but Tone.js has not been used yet.
    expect(tone.log).toEqual([
      "createAudioContext (session playback)",
      "loadTone",
    ]);
    expect(tone.context.resumed).toBe(1);
    expect(tone.player.getState()).toBe("loading");

    await loading;
    expect(tone.log).toEqual([
      "createAudioContext (session playback)",
      "loadTone",
      "useContext",
      "start",
      "loadSamples",
    ]);
    expect(tone.states).toEqual(["loading", "ready"]);
  });

  // The first question must not start before the piano can play it.
  it("resolves load() only once every sample has loaded", async () => {
    let samplesLoaded = () => {};
    const tone = fakeTone({
      samples: new Promise((resolve) => {
        samplesLoaded = resolve;
      }),
    });
    let loaded = false;
    const loading = tone.player.load().then(() => {
      loaded = true;
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(tone.log).toContain("loadSamples");
    expect(loaded).toBe(false);
    expect(tone.player.getState()).toBe("loading");

    samplesLoaded();
    await loading;
    expect(tone.player.getState()).toBe("ready");
  });

  it("is safe to call twice: Tone.js and the samples load once", async () => {
    const tone = fakeTone();
    await Promise.all([tone.player.load(), tone.player.load()]);
    await tone.player.load();
    expect(tone.loadToneCalls()).toBe(1);
    expect(tone.log.filter((entry) => entry === "loadSamples")).toHaveLength(1);
  });

  it("closes its own context when Tone.js cannot use it (Firefox)", async () => {
    const tone = fakeTone({ acceptsContext: false });
    await tone.player.load();
    expect(tone.context.closed).toBe(1);
    expect(tone.log).toContain("start");
    expect(tone.player.getState()).toBe("ready");
  });

  it("reports an error, closes the created context, and retries on the next load", async () => {
    const tone = fakeTone({ failLoad: true });
    await expect(tone.player.load()).rejects.toThrow("network down");
    expect(tone.player.getState()).toBe("error");
    expect(tone.context.closed).toBe(1);
    await expect(tone.player.load()).rejects.toThrow("network down");
    expect(tone.loadToneCalls()).toBe(2);
    expect(tone.context.closed).toBe(2);
  });

  it("closes the context if importing Tone.js fails, and does not double-close when Tone.js rejected it", async () => {
    const failedImport = fakeTone({ failLoadTone: true });
    await expect(failedImport.player.load()).rejects.toThrow("chunk failed");
    expect(failedImport.context.closed).toBe(1);

    const rejectedThenFailed = fakeTone({
      acceptsContext: false,
      failLoad: true,
    });
    await expect(rejectedThenFailed.player.load()).rejects.toThrow(
      "network down",
    );
    expect(rejectedThenFailed.context.closed).toBe(1);
  });

  it("reports an error if the browser cannot create an audio context", async () => {
    const player = createTonePlayer("piano", {
      loadTone: () => Promise.reject(new Error("not reached")),
      createAudioContext: () => {
        throw new Error("Web Audio is not supported");
      },
      navigator: {},
    });
    await expect(player.load()).rejects.toThrow("Web Audio is not supported");
    expect(player.getState()).toBe("error");
  });
});

describe("createTonePlayer: playing", () => {
  it("loads if needed, then schedules every note on the audio clock by name", async () => {
    const tone = fakeTone();
    const playing = tone.player.play(cadenceTimeline(key), 120);
    await tone.player.load();
    await Promise.resolve();

    const notes = tone.voices[0]?.notes ?? [];
    expect(notes).toHaveLength(16);
    // Starts just after "now" (10 s on the fake clock); MIDI 48 goes to Tone.js
    // as "C3", never as the number 48, which Tone.js would read as 48 Hz.
    expect(notes[0]).toEqual({
      note: "C3",
      at: 10 + START_DELAY_SECONDS,
      duration: 0.45,
    });
    expect(notes.at(-1)?.at).toBeCloseTo(10 + START_DELAY_SECONDS + 1.5);
    expect(tone.player.getState()).toBe("playing");

    // Resolves when the timeline's last slot ends (5 beats at 120 bpm).
    expect(tone.timers.at(-1)?.seconds).toBeCloseTo(START_DELAY_SECONDS + 2.5);
    expect(tone.watchdogs.at(-1)?.seconds).toBeCloseTo(
      START_DELAY_SECONDS + 2.5 + PLAYBACK_WATCHDOG_GRACE_SECONDS,
    );
    tone.finishLatest();
    await playing;
    expect(tone.player.getState()).toBe("ready");
    expect(tone.watchdogs.at(-1)?.cancelled).toBe(true);
    expect(tone.stateListenerCount()).toBe(0);
  });

  it("stops what is playing before playing again, and resolves the earlier play()", async () => {
    const tone = fakeTone();
    await tone.player.load();
    const first = tone.player.play(cadenceTimeline(key), 90);
    await Promise.resolve();
    const second = tone.player.play(scaleTimeline(key), 90);
    await first;

    expect(tone.voices).toHaveLength(2);
    expect(tone.voices[0]?.fades).toEqual([STOP_FADE_SECONDS]);
    expect(tone.voices[1]?.fades).toEqual([]);
    expect(tone.timers[0]?.cancelled).toBe(true);
    expect(tone.player.getState()).toBe("playing");

    tone.player.stop();
    await second;
    expect(tone.voices[1]?.fades).toEqual([STOP_FADE_SECONDS]);
    expect(tone.player.getState()).toBe("ready");
  });

  it("lets a finished playback ring out, then fades it at the next play", async () => {
    const tone = fakeTone();
    await tone.player.load();
    const first = tone.player.play(scaleTimeline(key), 90);
    await Promise.resolve();
    tone.finishLatest();
    await first;
    expect(tone.voices[0]?.fades).toEqual([]);

    void tone.player.play(scaleTimeline(key), 90);
    await Promise.resolve();
    expect(tone.voices[0]?.fades).toEqual([STOP_FADE_SECONDS]);
  });

  it("does not start a play() that was stopped while still loading", async () => {
    const tone = fakeTone();
    const playing = tone.player.play(cadenceTimeline(key), 90);
    tone.player.stop();
    await playing;
    expect(tone.voices).toHaveLength(0);
    expect(tone.player.getState()).toBe("ready");
  });

  it("rejects a bad tempo before loading anything", async () => {
    const tone = fakeTone();
    await expect(tone.player.play(cadenceTimeline(key), 0)).rejects.toThrow(
      RangeError,
    );
    expect(tone.loadToneCalls()).toBe(0);
  });

  // Tapping Replay again and again: each play cuts off the one before, so
  // only the newest is ever left sounding.
  it("leaves only the newest of many quick plays sounding", async () => {
    const tone = fakeTone();
    await tone.player.load();
    const plays = Array.from({ length: 5 }, () =>
      tone.player.play(scaleTimeline(key), 90),
    );
    await Promise.all(plays.slice(0, -1));

    expect(tone.voices).toHaveLength(5);
    expect(tone.voices.slice(0, -1).map((voice) => voice.fades)).toEqual(
      Array.from({ length: 4 }, () => [STOP_FADE_SECONDS]),
    );
    expect(tone.voices.at(-1)?.fades).toEqual([]);
    expect(tone.timers.map((timer) => timer.cancelled)).toEqual([
      true,
      true,
      true,
      true,
      false,
    ]);
  });

  it("starts only the last of several plays made while still loading", async () => {
    const tone = fakeTone();
    const plays = [
      tone.player.play(cadenceTimeline(key), 90),
      tone.player.play(scaleTimeline(key), 90),
      tone.player.play(cadenceTimeline(key), 90),
    ];
    await tone.player.load();
    await Promise.all(plays.slice(0, -1));
    await Promise.resolve();
    expect(tone.voices).toHaveLength(1);
    expect(tone.voices[0]?.notes).toHaveLength(16); // the cadence's notes
  });

  // iPhone suspends audio when the phone locks or another app takes the
  // sound, and only a tap can resume it. play() is called from the tap.
  it("resumes the audio clock at every play, before anything is scheduled", async () => {
    const tone = fakeTone();
    await tone.player.load();
    const starts = () => tone.log.filter((entry) => entry === "start").length;
    expect(starts()).toBe(1);

    void tone.player.play(scaleTimeline(key), 90);
    // Synchronous: still inside the tap that called play().
    expect(starts()).toBe(2);
    void tone.player.play(scaleTimeline(key), 90);
    expect(starts()).toBe(3);
  });

  it("still plays if resuming rejects while the audio clock is running", async () => {
    const tone = fakeTone();
    await tone.player.load();
    tone.failNextStart();
    void tone.player.play(scaleTimeline(key), 90);
    await Promise.resolve();
    expect(tone.voices).toHaveLength(1);
    expect(tone.player.getState()).toBe("playing");
  });

  it("ends playback instead of hanging if resuming a suspended audio clock fails", async () => {
    const tone = fakeTone();
    await tone.player.load();
    tone.setRunning(false);
    tone.failNextStart();
    const playing = tone.player.play(scaleTimeline(key), 90);
    await playing;
    expect(tone.player.getState()).toBe("ready");
    expect(tone.voices[0]?.fades).toEqual([STOP_FADE_SECONDS]);
    expect(tone.timers[0]?.cancelled).toBe(true);
    expect(tone.watchdogs[0]?.cancelled).toBe(true);
    expect(tone.stateListenerCount()).toBe(0);
  });

  it("stops and resolves playback if the OS interrupts audio mid-phrase", async () => {
    const tone = fakeTone();
    await tone.player.load();
    const playing = tone.player.play(scaleTimeline(key), 90);
    await Promise.resolve();
    expect(tone.player.getState()).toBe("playing");

    tone.setRunning(false);
    await playing;
    expect(tone.player.getState()).toBe("ready");
    expect(tone.voices[0]?.fades).toEqual([STOP_FADE_SECONDS]);
    expect(tone.timers[0]?.cancelled).toBe(true);
    expect(tone.watchdogs[0]?.cancelled).toBe(true);
    expect(tone.stateListenerCount()).toBe(0);
  });

  it("resolves playback via the wall-clock watchdog if the audio clock stalls", async () => {
    const tone = fakeTone();
    await tone.player.load();
    const playing = tone.player.play(scaleTimeline(key), 90);
    await Promise.resolve();

    tone.fireLatestWatchdog();
    await playing;
    expect(tone.player.getState()).toBe("ready");
    expect(tone.voices[0]?.fades).toEqual([STOP_FADE_SECONDS]);
    expect(tone.timers[0]?.cancelled).toBe(true);
    expect(tone.stateListenerCount()).toBe(0);
  });

  it("does nothing on stop() when nothing is playing", () => {
    const tone = fakeTone();
    tone.player.stop();
    expect(tone.states).toEqual([]);
  });

  it("loads and creates voices for electric-piano using its registry entry", async () => {
    const tone = fakeTone({ instrument: "electric-piano" });
    expect(tone.player.instrument).toBe("electric-piano");
    const playing = tone.player.play(cadenceTimeline(key), 90);
    await tone.player.load();
    await Promise.resolve();

    expect(tone.loadedInstruments).toEqual(["electric-piano"]);
    expect(tone.createdVoices).toEqual(["electric-piano"]);
    tone.finishLatest();
    await playing;
  });
});
