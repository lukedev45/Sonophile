export const INSTRUMENT_IDS = ["piano"] as const;

/** The instruments the app can play. Adding one means a new entry and samples. */
export type InstrumentId = (typeof INSTRUMENT_IDS)[number];

/** The instrument used when the user has not chosen another. */
export const DEFAULT_INSTRUMENT: InstrumentId = "piano";

export type Instrument = Readonly<{
  id: InstrumentId;
  /** Lower-case name shown in UI messages ("Loading the piano…"). */
  label: string;
  /**
   * Where the sample files live. Versioned: files there are served as
   * immutable, so changed samples go in a new folder (v2), never over these.
   */
  baseUrl: string;
  /**
   * Note name (as Tone.js reads it, sharps only) to file name. The sampler
   * repitches the nearest sample for notes in between.
   */
  samples: Readonly<Record<string, string>>;
  /** How long a note takes to fade after it is released. */
  releaseSeconds: number;
  /** Output level, below 0 to leave headroom for four-note chords. */
  volumeDb: number;
}>;

/**
 * The instrument registry. Nothing outside src/audio/ knows which instruments
 * exist or how they sound; callers pass an InstrumentId.
 */
export const INSTRUMENTS: Readonly<Record<InstrumentId, Instrument>> = {
  piano: {
    id: "piano",
    label: "piano",
    baseUrl: "/samples/piano/v1/",
    // Salamander Grand Piano V3 was recorded every three semitones; these are
    // its notes from C2 to C6. File names spell sharps as "s" because "#"
    // starts the fragment of a URL.
    samples: {
      C2: "C2.mp3",
      "D#2": "Ds2.mp3",
      "F#2": "Fs2.mp3",
      A2: "A2.mp3",
      C3: "C3.mp3",
      "D#3": "Ds3.mp3",
      "F#3": "Fs3.mp3",
      A3: "A3.mp3",
      C4: "C4.mp3",
      "D#4": "Ds4.mp3",
      "F#4": "Fs4.mp3",
      A4: "A4.mp3",
      C5: "C5.mp3",
      "D#5": "Ds5.mp3",
      "F#5": "Fs5.mp3",
      A5: "A5.mp3",
      C6: "C6.mp3",
    },
    releaseSeconds: 1,
    volumeDb: -6,
  },
};

/** The lower-case display name of an instrument, for UI messages. */
export function instrumentLabel(id: InstrumentId): string {
  return INSTRUMENTS[id].label;
}
