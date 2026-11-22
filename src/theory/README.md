# src/theory

Music theory as pure TypeScript, with no dependencies, so it runs unchanged on client and server. Code outside this folder imports from `index.ts` only.

## Rules enforced by tooling

- **Imports:** files here may import only files beside them (`./name`). ESLint rejects packages, Node built-ins, the `@/` alias, `../` paths and `import()`. Tests (`*.test.ts`) and test helpers (`*.testutil.ts`) may also import `vitest` and `fast-check`. See [decision 0012](../../docs/decisions/0012-theory-imports-only-its-own-files.md).
- **Coverage:** `pnpm test` fails if line, branch, function or statement coverage of this folder drops below 100%. See [decision 0013](../../docs/decisions/0013-coverage-enforced-by-pnpm-test.md).

## How it is built

- Everything is plain readonly data and plain functions. Notation follows the Music conventions in `AGENTS.md`.
- A pitch class is a letter and an accidental (double flat to double sharp); a pitch adds an octave. Spelling is always kept: B#3 and C4 are enharmonic but not equal.
- An interval is two signed integers, letter steps and semitones. Its quality and number are derived from them, never stored. Transposition moves the letter by the steps, then picks the accidental that moves the sound by the semitones, which is why C# up a major third is E#.
- A scale degree is a number 1 to 7 and an alteration, relative to the major scale on the tonic, whatever the key's mode. A degree's pitch class is the tonic transposed by the degree's interval.
- Anything that would need more than a double sharp or flat throws a `RangeError` (`#3` in B# major would be D###). Parsers throw a `SyntaxError` that quotes the input and says what is wrong with it.

## Tests

- `spec-cases.ts` is Luke's specification and must not be edited by agents. `spec-cases.test.ts` runs every case against the public API.
- Each `*.test.ts` beside a file has unit tests and, where the inputs are too many to list, fast-check property tests. A failing property prints a `seed` and `path`; pass them back as `{ seed, path }` in the `fc.assert` options to replay it.
- Finite inputs (all 35 pitch classes, 35 degrees, 315 keys) are checked exhaustively instead of sampled.
- `test/crosscheck/tonal.test.ts`, outside `src/`, compares transposition and interval names with the tonal library over a bounded range.
