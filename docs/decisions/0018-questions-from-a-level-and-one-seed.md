# 0018. Make each question from a level id and one seed, versioned as a whole

- **Status:** Accepted
- **Date:** 2026-11-24
- **Decided by:** Luke, approving the agent's Phase 2 plan
- **Phase / brief:** Phase 2, PR 1 (levels and seeded questions)

## Context

The Phase 2 brief requires a question to be fully determined by its seed, level id and generator version, so that the server can regenerate it in Phase 4 and re-check the answer. Each question draws its key from a pool of 12 major keys using its seed, and its phrase from the melody generator of decision 0017.

Before planning, the agent measured two problems with the obvious approach:

- If the key is drawn from `createRandom(seed)` and the phrase from `generateMelody(settings, seed)`, both start from the same random number. In level 3, all 961 of 12,000 seeds that gave C major also gave the low tonic as the note.
- Range 0 to 7 holds the tonic twice (positions 0 and 7), and the generator picks a single note evenly by position. Over 12,000 seeds, 1 was the answer 50% of the time in level 1, 33% in level 2 and 25% in level 3, against a fair 33%, 20% and 14%.

## Decision

- **Where:** levels, the key pool and `makeQuestion` live in `src/exercises/` rather than `src/theory/`, because levels carry display names and are not music theory. The folder follows `src/theory/`'s rules (decision 0019).
- **Draws:** `makeQuestion(levelId, seed)` takes, in order, from `createRandom(seed)`: the key (`pick` from `MAJOR_KEY_POOL`), then a melody seed (`next() >>> 1`, 31 bits, always a valid seed), then, for one-note levels only, the degree (`pick` among the level's degrees that fit its start and end filters and range). The phrase is `generateMelody` with the melody seed, and for one-note levels with `startDegrees` narrowed to the chosen degree, so the generator still picks which octave.
- **No generator change:** the melody generator and its golden phrases are untouched. The generator already rejects impossible settings with a `MelodySettingsError` before drawing anything, so questions never retry.
- **Versioning:** `QUESTION_GENERATOR_VERSION = 1` is stored with each attempt. It covers the key pool and its order, each level's melody settings, the order of draws, and the melody generator version. `question-goldens.test.ts` locks its output for every level, seed 0 and the largest seed.
- **Register:** unchanged from Phase 1: the tonic sits between G3 and F#4, as does the root of the cadence's first chord. Over all levels and keys, notes run from D3 to F#5.
- **Session seeds:** `questionSeeds(sessionSeed, count)` derives a session's question seeds from one seed, so the Phase 2 end-to-end test can fix a single number.

## Alternatives considered

- **Use the question seed for both the key and the melody:** simplest, but it ties the first note to the key, as measured above.
- **Derive the melody seed arithmetically (seed + 1, seed XOR a constant):** works, but drawing it from the same stream needs no new rule and keeps every choice in one documented order.
- **Leave the tonic twice as likely in one-note levels:** no extra rule, but a learner who always answers 1 would score 50% in level 1.
- **Range 0 to 6 for one-note levels:** even degrees, but the upper tonic, which the brief's range includes, would never be heard.
- **Store the melody generator version on its own:** it would not record changes to level settings or the key pool, which also change questions.

## Consequences

- Changing any level's melody settings, the key pool or its order needs a new question generator version and new goldens in the same pull request. Renaming a level does not.
- Phase 4's server must keep the code for every question generator version it still accepts.
- The same seed gives the same key at every level. Sessions draw fresh random seeds, so this is not noticeable.
- The same key can come up in consecutive questions, 1 time in 12.
