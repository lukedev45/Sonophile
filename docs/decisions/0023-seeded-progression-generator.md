# 0023. Generate progressions with a feasibility table and even draws, locked by versioned goldens

- **Status:** Proposed
- **Date:** 2026-11-30
- **Decided by:** Luke, approving the agent's Phase 3 plan
- **Phase / brief:** Phase 3, PR 3 (progression generator and timeline)

## Context

Phase 3 adds a chords-and-progressions skill where a single chord is a progression of length one, and Phase 4's server will regenerate every harmony question from its seed and settings to re-check answers. Like the melody generator (decision 0017), progression generation must be pure, deterministic across Node and every browser, finish without retries, and reject impossible settings clearly before drawing anything.

## Decision

- **No retries:** `generateProgression(settings, seed)` in `src/theory/progression.ts` runs `plan(settings)` before any random draw. It validates length (1 to 8), deduplicates `settings.chords` preserving first-seen order so duplicates cannot skew probabilities, checks that every allowed chord is spellable in `key` via `chordTones`, checks `startChords` and `endChords` are subsets of `chords`, checks that multi-chord settings without repeats have at least two distinct chords, and builds a backwards feasibility table recording which chords at each slot can still reach an allowed ending. Any failure throws a `ProgressionSettingsError` with a typed `problem` code.
- **Even draws, one per chord:** slot 0 picks evenly (`random.pick`) from feasible start chords; each later slot picks evenly from chords that can still finish and respect `allowRepeats` (default `false`). One draw per chord, using `createRandom(seed)` (sfc32).
- **Recipes:** `ProgressionRecipe` in `src/theory/progression-presets.ts` expresses chords, `startChords`, and `endChords` as roman numeral strings (`"I"`, `"IV"`, `"V"`), turned into `ProgressionSettings` for a key by `progressionSettings`.
- **Versioning and goldens:** `PROGRESSION_GENERATOR_VERSION = 1`. `src/theory/progression-goldens.ts` locks 8 fixed cases across presets A, B and C (including seed 0 and `MAX_SEED`), verified by Vitest in Node and by `/lab`'s `DeterminismCheck` in each browser. `QUESTION_GENERATOR_VERSION` stays at 1 while existing levels' outputs do not change.
- **Timeline:** `progressionTimeline(key, chords)` in `src/theory/timeline-builders.ts` voices chords with `voiceChords` unchanged (root in the bass, close position above, least voice movement) at two beats per chord. One chord gives the exact same timeline as `chordTimeline`.

## Alternatives considered

- **Weighted transitions (functional harmony probabilities such as V → I):** adds tuning weights before we have ear-test evidence that uniform non-repeating progressions fall short, and would bias single-chord or short-progression tests. Can be added later with a version bump if Luke's ear checks ask for it.
- **Require chords to be diatonic to `key`:** would block borrowed chords (`bVII` in major, raised-7 `V` in natural minor). Checking spellability via `chordTones` rejects impossible triple-sharp/flat spellings while keeping borrowed chords usable.
- **Reject duplicate chords in `settings.chords` instead of deduplicating:** `melody.ts` ignores duplicate degrees rather than throwing; deduplicating in first-seen order keeps both generators consistent and prevents accidental probability skew.
- **Generate and retry on dead ends:** can loop forever on impossible settings such as two chords from I, IV and V starting and ending on I with no repeats.

## Consequences

- Any change to draw order, deduplication, or transition rules requires bumping `PROGRESSION_GENERATOR_VERSION` and regenerating `PROGRESSION_GOLDENS` in the same pull request.
- `src/theory/` stays at 100% test coverage with zero external dependencies and no changes to any existing export's behaviour.
- PR 4 can generate single-chord and multi-chord harmony questions through `makeQuestion` with no extra fairness draw (unlike one-note melodies, chords have no octave duplication).
