// The public API of the audio module. Code outside src/audio/ imports from
// here, and never imports Tone.js itself.

export { preferPlaybackAudioSession } from "./audio-session";
export {
  createFakePlayer,
  type FakePlayer,
  type FakePlayerOptions,
} from "./fake-player";
export {
  DEFAULT_INSTRUMENT,
  INSTRUMENT_IDS,
  instrumentDisplayName,
  type InstrumentId,
  instrumentLabel,
} from "./instruments";
export type { Player, PlayerState } from "./player";
export { createTonePlayer } from "./tone-player";
