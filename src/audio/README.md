# src/audio

Playback. The only code that knows which instruments exist or uses Tone.js; everything else creates a `Player` for an `InstrumentId` and passes it timelines from `@/theory`. Import from `index.ts`.

## How it fits together

- `instruments.ts`: the registry, keyed by `InstrumentId` (`"piano"` and `"electric-piano"`). Each entry has a versioned base path, a note-to-file map, a release time and a volume. A new instrument is a new entry plus its samples, nothing else.
- `schedule.ts`: pure. Turns a timeline in beats into notes in seconds at a tempo, each released at 90% of its slot so repeated notes stay distinct.
- `midi-note.ts`: MIDI number to the note name Tone.js expects (69 is `"A4"`). Tone.js reads a bare number as hertz, so this conversion is never skipped.
- `player.ts`: the `Player` interface: `load()`, `play(timeline, bpm)`, `stop()` and a state (idle, loading, ready, playing, error) that React follows with `useSyncExternalStore`.
- `tone-player.ts`: the real player. It creates the AudioContext synchronously inside the first tap, because iPhone Safari only lets audio start there, then loads Tone.js. Each playback gets its own voice; stopping or replacing it fades it out over 50 ms and disposes it, which also cancels notes not yet started, so quick replays never overlap. Every `play()` also resumes the audio clock before scheduling, because iPhone suspends audio when the phone locks or another app takes the sound, and only a tap may resume it.
- `tone-adapter.ts`: the only file that loads Tone.js, with `import("tone")`, so it is never in a page's initial JavaScript. It wraps the handful of Tone.js calls the player needs, which lets the player be tested with a fake.
- `audio-session.ts`: sets `navigator.audioSession.type = "playback"` where supported, so iPhones play sound with the silent switch on.
- `fake-player.ts`: a silent `Player` that records what it was asked to play, for tests.

## Rules enforced by tooling

- ESLint rejects a static `import … from "tone"` anywhere (type-only imports are allowed), and `import("tone")` outside this folder.
- No test needs a real audio context: the Tone.js player is tested through a fake adapter.

## Samples

`public/samples/piano/v1/` holds 17 MP3s built by `scripts/build-piano-samples.sh` from Salamander Grand Piano V3 (CC BY 3.0), with a `LICENSE.txt` saying what was changed. They are served as immutable, so never change a published file: put new samples in `v2`. See [decision 0016](../../docs/decisions/0016-piano-samples.md).
