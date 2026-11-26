// The public API of the audio module. Code outside src/audio/ imports from
// here, and never imports Tone.js itself.

export { preferPlaybackAudioSession } from "./audio-session";
export {
  createFakePlayer,
  type FakePlayer,
  type FakePlayerOptions,
} from "./fake-player";
export { INSTRUMENT_IDS, type InstrumentId } from "./instruments";
export type { Player, PlayerState } from "./player";
export { createTonePlayer } from "./tone-player";
