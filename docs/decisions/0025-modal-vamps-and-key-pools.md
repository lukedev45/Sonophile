# 0025. Establish dorian, mixolydian, lydian and phrygian with three-chord modal vamps and minimal-accidental key pools

- **Status:** Accepted
- **Date:** 2026-11-30
- **Decided by:** Luke, approving the agent's Phase 3 plan
- **Phase / brief:** Phase 3, PR 8 (modes)

## Context

Phase 3 adds melodic dictation in four diatonic modes (dorian, mixolydian, lydian and phrygian). Unlike major (`I IV V I`) and minor (`i iv V i`), a traditional dominant cadence would obscure a mode's characteristic scale degree (for example, a raised leading tone in mixolydian or dorian). Each mode needs a short key-establishing vamp, a deterministic 12-key pool free of double accidentals, and a compact ladder on `/practice` without altering any existing level's generated questions.

## Decision

- **Modal vamps in `src/theory/cadence.ts`:**
  - `dorian`: `i IV i` (highlights the natural 6 alongside minor `i`)
  - `mixolydian`: `I bVII I` (highlights the flat 7 alongside major `I`)
  - `lydian`: `I II I` (highlights the raised `#4` alongside major `I`)
  - `phrygian`: `i bII i` (highlights the flat 2 alongside minor `i`)
  - `cadenceTimeline` already gives one beat per chord and two beats on the final tonic (4 beats total), voiced through `voiceChords` unchanged. `locrian`, `harmonic minor` and `melodic minor` still have no default cadence and throw.
- **48 modal keys in `src/exercises/key-pool.ts`:** four 12-key pools (`DORIAN_KEY_POOL`, `MIXOLYDIAN_KEY_POOL`, `LYDIAN_KEY_POOL`, `PHRYGIAN_KEY_POOL`) in circle-of-fifths order. Every key spells its seven-note scale and its vamp with zero double accidentals and the minimum possible accidental count across enharmonic tonic spellings. For each mode's single 6-accidental tritone tie, we chose `Ab dorian` (over `G# dorian`), `Db mixolydian` (over `C# mixolydian`), `B lydian` (over `Cb lydian`), and `Bb phrygian` (over `A# phrygian`).
- **Four modal skills, three levels each (`src/exercises/levels.ts`):** `melody-dorian`, `melody-mixolydian`, `melody-lydian` and `melody-phrygian`, each with levels `1` (single note, all seven degrees), `2` (four-note stepwise phrases ending on 1), and `3` (five-note phrases, moves up to a third).
- **Versioning:** `QUESTION_GENERATOR_VERSION` remains `1`. All 36 existing goldens (major, minor and harmony) pass unchanged, and 15 new modal goldens lock the 12 new levels.

## Alternatives considered

- **Four-chord modal cadences (such as `i IV i IV` or `i bVII IV i`):** longer than needed to establish the tonic and colour tone, and ending off the tonic weakens the sense of home. Three chords returning to the tonic held for two beats matches the brief and keeps the cadence quick before every question.
- **Reuse the 12 major tonics for every mode:** would produce double sharps or flats in modal scales (for example `F# lydian` has `E#` and `B#` — 7 sharps — whereas `Gb lydian` has 5 flats; `Ab phrygian` has 7 flats whereas `G# phrygian` has 5 sharps). Computing a minimal-accidental pool per mode keeps every modal scale clean.
- **Add modal harmony skills in the same PR:** out of scope for Phase 3; harmony stays major-only until a later brief.

## Consequences

- All four modal skills are playable end-to-end on `/practice` and their vamps work in `/lab` without changing the exercise engine, guest storage or practice screens.
- Changing any modal key pool's spellings or order later will require bumping `QUESTION_GENERATOR_VERSION` and regenerating `question-goldens.test.ts`.
- Luke may still add modal vamp cases to `src/theory/spec-cases.ts` (left untouched by this PR per `AGENTS.md`).
