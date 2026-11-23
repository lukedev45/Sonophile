# 0017. Generate melodies with sfc32 and a feasibility table, locked by versioned goldens

- **Status:** Accepted
- **Date:** 2026-11-23
- **Decided by:** Luke, approving the agent's plan
- **Phase / brief:** Phase 1, Brief 1.4

## Context

Every Phase 2 dictation question comes from the melody generator, and in Phase 4 the server regenerates a question from its seed and settings to check the answer. So the same inputs must give the same phrase in every browser and in Node, generation must always finish, and impossible settings must fail clearly before anything is generated.

## Decision

- **Random numbers:** sfc32 (a published 32-bit generator that passes the standard statistical suites), its state filled from the seed by splitmix32 so that neighbouring seeds give unrelated output, with 12 warm-up rounds. Integer arithmetic only: additions, bit operations and `Math.imul`. Seeds are 0 to 2,147,483,647 to fit a Postgres integer column. `int(min, max)` scales a draw by multiplying and dividing exactly, with no retry loop (bias at most range ÷ 2³²). Known answers are cross-checked against an independent Python implementation.
- **No retries:** before any draw, a table is built backwards from the last note, recording which states (scale position, plus whether the previous move was a leap still to be answered) can still reach a valid ending. Each note is drawn only from moves that lead to such a state, so generation always completes. If no first note can, a `MelodySettingsError` says why, with a `problem` code for code to check.
- **Rules and weights:** the brief's eight hard rules; rule 7 uses the theory module's interval qualities, and a leap is a move of 3 or more scale steps. Integer weights 16, 4, 2 and 1 for steps, thirds, fourths and larger, 2 for a repeat where allowed, and 4 times the weight for a step back after a leap. One draw per note, in order.
- **Versioning:** `MELODY_GENERATOR_VERSION = 1`. `melody-goldens.ts` holds the exact output for 11 fixed cases across settings A, B and C, shared by the tests and the lab's in-browser self-check.
- **Lint:** in `src/theory/`, ESLint rejects `Math.random`, `Math.pow`, `**`, exponentials, logarithms, trigonometry, `cbrt`, `hypot`, `Date`, `performance` and `crypto`. JavaScript engines may differ in the last bit of those Math functions, and the others are sources of randomness or time.

## Alternatives considered

- **mulberry32:** simpler, with one 32-bit state, but it cannot produce about a third of all 32-bit values.
- **Generate and retry until the rules hold:** simple, but can run for a long time or forever on tight settings, which the brief rules out.
- **Rejection sampling in `int()`:** perfectly unbiased, but a loop; the bias it removes is far below anything that matters here.

## Consequences

- Any change that alters output (rules, weights, draw order, the generator) needs a version bump and regenerated goldens in the same pull request. Phase 4 must store the generator version with each question.
- The weights are a first guess; Luke tunes them by ear, which before version 1 ships needs only new goldens.
