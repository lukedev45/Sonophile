# src/theory

Music theory as pure TypeScript, with no dependencies, so it runs unchanged on client and server. Code outside this folder imports from `index.ts` only.

## Rules enforced by tooling

- **Imports:** files here may import only files beside them (`./name`). ESLint rejects packages, Node built-ins, the `@/` alias, `../` paths and `import()`. Tests (`*.test.ts`) and test helpers (`*.testutil.ts`) may also import `vitest` and `fast-check`. See [decision 0012](../../docs/decisions/0012-theory-imports-only-its-own-files.md).
- **Coverage:** `pnpm test` fails if line, branch, function or statement coverage of this folder drops below 100%. See [decision 0013](../../docs/decisions/0013-coverage-enforced-by-pnpm-test.md).
- **No browser or Node globals:** `pnpm typecheck` also checks this folder with `tsconfig.pure.json`, which has no DOM or Node types, so `window`, `localStorage`, `setTimeout` or `process` fail to compile. See [decision 0019](../../docs/decisions/0019-exercises-are-pure-like-theory.md).

## How it is built

- Everything is plain readonly data and plain functions. Notation follows the conventions in `.agents/skills/music-theory/SKILL.md`.
- A pitch class is a letter and an accidental (double flat to double sharp); a pitch adds an octave. Spelling is always kept: B#3 and C4 are enharmonic but not equal.
- An interval is two signed integers, letter steps and semitones. Its quality and number are derived from them, never stored. Transposition moves the letter by the steps, then picks the accidental that moves the sound by the semitones, which is why C# up a major third is E#.
- A scale degree is a number 1 to 7 and an alteration, relative to the major scale on the tonic, whatever the key's mode. A degree's pitch class is the tonic transposed by the degree's interval.
- A chord is a root degree and a quality (major, minor, diminished, augmented), so borrowed chords such as bVII need no special case. Its tones are the root transposed by the quality's intervals, which keeps spelling right in every key. A mode's diatonic triads, and their roman numerals, depend only on the mode.
- Voicing follows Brief 1.2's rules exactly: bass root in E2–D#3, upper voices in close position in E3–G5, the first chord in root position with its root in G3–F#4, and each later chord the arrangement with the least total movement (ties go to the lower top note).
- A timeline is a list of events in beats (start, length, pitches), so the audio layer chooses the tempo. Builders make the default cadence, a block chord, a chord progression (`progressionTimeline`, two beats per chord voiced with `voiceChords`), a scale, and single notes one beat each (`notesTimeline`, which a generated phrase also uses).
- `random.ts` is the only source of randomness: sfc32 seeded by splitmix32, integer arithmetic only, seeds from 0 to 2,147,483,647. The caller supplies the seed; nothing here reads the clock or `Math.random`.
- `melody.ts` generates a phrase from settings and a seed. Before drawing anything it works backwards from the last note to find which positions can still lead to a valid ending, so it never retries and throws a `MelodySettingsError` up front for impossible settings. It takes exactly one draw per note. Any change to its output must bump `MELODY_GENERATOR_VERSION` and regenerate `melody-goldens.ts` in the same pull request.
- `progression.ts` generates a chord progression from settings and a seed in the same way: backwards feasibility before any draw, `ProgressionSettingsError` up front (including for chords that cannot be spelled in the key), and one even draw per chord among chords that can still reach a valid ending. Any change to its output must bump `PROGRESSION_GENERATOR_VERSION` and regenerate `progression-goldens.ts` in the same pull request.
- `position.ts` turns scale positions (0 the tonic, 7 the tonic an octave up, -1 the note below) into degrees and spelled pitches, with the tonic in G3–F#4, and finds the position of a degree nearest another position. `melody.ts` works its pitches out the same way but keeps its own copy, because it reads the mode's degrees once per phrase; a test checks the two agree on every generated note.
- Anything that would need more than a double sharp or flat throws a `RangeError` (`#3` in B# major would be D###). Parsers throw a `SyntaxError` that quotes the input and says what is wrong with it.

## Tests

- `spec-cases.ts` is Luke's specification and must not be edited by agents. `spec-cases.test.ts` runs every case against the public API.
- ESLint also enforces determinism here: no `Math.random`, `Math.pow`, `**`, exponentials, logarithms or trigonometry (their last bit can differ between JavaScript engines), and no `Date`, `performance` or `crypto`.
- `melody-goldens.ts` and `progression-goldens.ts` lock each generator's exact output for fixed seeds. The tests check them in Node and the lab's self-check in each browser.
- Each `*.test.ts` beside a file has unit tests and, where the inputs are too many to list, fast-check property tests. A failing property prints a `seed` and `path`; pass them back as `{ seed, path }` in the `fc.assert` options to replay it.
- Finite inputs (all 35 pitch classes, 35 degrees, 315 keys) are checked exhaustively instead of sampled.
- `test/crosscheck/tonal.test.ts`, outside `src/`, compares transposition and interval names with the tonal library over a bounded range.
