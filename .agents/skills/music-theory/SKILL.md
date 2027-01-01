---
name: music-theory
description: >-
  Music notation, pitch spelling, scale degree, Roman numeral, golden
  versioning, and domain-proof conventions for Sonophile. Load when editing or
  reviewing src/theory/, src/exercises/, or src/audio/.
---

# Music Theory & Generator Conventions

## Notation

- **Scientific pitch notation:** `C4` is middle C (MIDI 60). Octave numbers increment at `C` (`B#3` sounds like `C4`; `Cb4` sounds like `B3`). Equal temperament, `A4 = 440 Hz`.
- **Pitches & pitch classes:** Uppercase letter + optional accidental (`#`, `b`, `##` / `x`, `bb`) + octave for pitches (`F#4`, `Bbb3`), or without octave for pitch classes (`Eb`).
- **Intervals:** Quality then number (`P5`, `M3`, `m6`, `A4`, `d5`, `M9`); leading `-` for descending (`-M2`).
- **Keys:** `<Tonic> <mode>` in lowercase mode (`F# major`, `D dorian`, `G# harmonic minor`); `minor` means natural minor.
- **Scale degrees & numerals:** Named relative to the major scale on the same tonic (`b3` and `bIII` in A minor). Numeral case encodes quality; `°` (or `o`) marks diminished, `+` marks augmented.

## Representation & Purity

- Spelling is never guessed from MIDI/sound: pitches preserve their letter across transposition (`C#` + `M3` = `E#`, never `F`).
- Arithmetic in `src/theory/` is integer-only (letters, accidentals, semitones). Frequencies exist only in `src/audio/`.
- ESLint + `tsconfig.pure.json` forbid React, Next.js, Tone.js, DOM/Node APIs, `Math.random`, `Date`, `Intl`, `crypto`, `**`, and inexact `Math.*` in pure modules.

## Specifications, Goldens & Proof

- `src/theory/spec-cases.test.ts` is Luke's immutable specification — never edit or delete tests there. If one fails or looks wrong, stop and ask.
- Any generator output change must bump `MELODY_GENERATOR_VERSION`, `PROGRESSION_GENERATOR_VERSION`, and/or `QUESTION_GENERATOR_VERSION` and regenerate goldens in the same PR.
- Verify domain output with `pnpm evidence:domain` (or `-- --seeds=10000` for deep statistical audits).
