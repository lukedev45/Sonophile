# 0041. Add Electric Piano (jRhodes3d) as the second sampled instrument

- **Status:** Accepted
- **Date:** 2027-01-01
- **Decided by:** Luke, choosing between options proposed after mobile header compaction
- **Phase / brief:** Post-Phase 6, Second Instrument

## Context

Sonophile's playback architecture (`src/audio/`) and storage schemas (`Attempt.instrument`) were designed around `InstrumentId` so adding a second instrument teaches ear generalization across timbres without touching music theory (`src/theory/`), exercise generation (`src/exercises/`), learning rules (`src/learning/`), or PostgreSQL migrations.

`sfzinstruments/jlearman.jRhodes3d` (commit `4508215a0ec6613a2af19d6f4dc7b329e0e7bba0`, revised by Jeff Learman to CC BY 4.0 in November 2026) provides clean, dry mono recordings of a 1977 Rhodes Mark I Stage 73 across five velocity layers.

## Decision

- **Source & license:** Use 12 mono velocity-layer-4 FLAC files (`B1` to `D6`) from `jRhodes3d-mono/` under **CC BY 4.0**, reproduced and verified by SHA-256 checksum via `scripts/build-electric-piano-samples.sh`.
- **Self-hosted immutable assets:** Transcode to 96 kbps mono MP3 (`4.0 s` trim, `0.5 s` fade-out, stripped metadata, bitexact encoding -> `576 KB` total) under `public/samples/electric-piano/v1/` with `LICENSE.txt` and footer attribution. Served with the existing `Cache-Control: public, max-age=31536000, immutable` rule for `/samples/*`.
- **Loudness parity:** Measured `jRhodes3d` FLACs average ~16 dB hotter than Salamander piano (`-13.0 dB` vs `-29.4 dB` mid-range mean), so `INSTRUMENTS["electric-piano"].volumeDb` is set to `-16` (`releaseSeconds: 0.6`) to keep switching smooth and preserve headroom for four-note close voicings.
- **Shared AudioContext on switch:** Updating `src/audio/tone-adapter.ts` so `Tone.setContext` runs only for the first player avoids cross-context `ToneAudioBuffers` errors when users switch instruments in the same tab.
- **Practice-level picker & persistence:** `InstrumentPicker` renders on the practice level and review views without disturbing the compact two-row mobile `SiteHeader`, persisting selection in `localStorage` (`sonophile.instrument`) via Zod validation.

## Alternatives considered

- **Acoustic guitar as the second instrument:** Stronger transient contrast, but lower close-voiced chords require heavier envelope shaping and lose sustained harmonic blending. Left as a natural third-instrument candidate.
- **Header-level instrument switcher:** Adds clutter to the two-row mobile top bar where pages like `/stats` and `/privacy` play no audio.

## Consequences

- `src/theory/`, `src/exercises/`, `src/learning/`, and Prisma schemas remain untouched.
- Any change to sample files or trimming requires a new `v2` directory under `public/samples/electric-piano/`.
