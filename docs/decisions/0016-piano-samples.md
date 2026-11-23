# 0016. Self-host 17 Salamander piano samples as immutable, versioned MP3s

- **Status:** Accepted
- **Date:** 2026-11-23
- **Decided by:** Luke, choosing between options the agent proposed
- **Phase / brief:** Phase 1, Brief 1.3

## Context

Brief 1.3 asks for the Salamander Grand Piano by Alexander Holm (CC BY 3.0): one mid-velocity layer, every three semitones from C2 to C6, trimmed with a fade, encoded as MP3, under about 1.5 MB in total, self-hosted under `public/samples/piano/v1/` with a long, immutable cache header, and credited.

archive.org hosts Salamander Grand Piano V3 (item `SalamanderGrandPianoV3`, creator Alexander Holm, licence CC BY 3.0) in three forms: 44.1 kHz 16-bit WAV (489 MB), 48 kHz 24-bit WAV (1.4 GB) and Ogg Vorbis (78 MB).

## Decision

- **Source:** the 44.1 kHz 16-bit archive, checked against archive.org's SHA-1. Ogg was ruled out because converting one lossy format to another loses quality twice; 48 kHz 24-bit adds nothing audible after MP3 encoding.
- **Selection:** the 17 notes C2, D#2, F#2 … C6 at velocity layer 8 of 16.
- **Processing:** leading silence removed, cut to 4 seconds with a 0.5 second fade-out, 128 kbps stereo MP3 without metadata, about 1.1 MB in total. Sharps are spelled `s` in file names (`Ds2.mp3`) because `#` starts a URL fragment.
- **Reproducible:** `scripts/build-piano-samples.sh` rebuilds the files from the archive. The archive itself is not committed.
- **Serving:** `next.config.ts` sends `Cache-Control: public, max-age=31536000, immutable` for `/samples/*`, and the Docker runtime image now copies `public/`. Cloudflare caches `.mp3` by default and respects that header.
- **Credit:** `LICENSE.txt` beside the samples (source, author, licence, changes), and the site footer.

## Alternatives considered

- **Hotlinking the samples Tone.js's examples use:** forbidden by the brief, and outside our control.
- **Shorter notes or mono:** smaller, but four seconds covers the longest lab playback (a two-beat chord at 60 bpm plus its release), and the budget allows stereo.

## Consequences

- A published file must never change. New or different samples go in `v2`, with the registry in `src/audio/instruments.ts` pointing at it.
- Repitching covers notes between samples by up to a semitone and a half, which is inaudible for ear training.
- Changing the velocity layer, length or bitrate means a new version folder.
