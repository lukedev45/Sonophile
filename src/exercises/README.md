# src/exercises

The exercise engine and exercise types. Questions are sequences produced by seeded, deterministic generators. Pure TypeScript, so the server reuses it to re-check answers. Code outside this folder imports from `index.ts` only.

## Rules enforced by tooling

- **Imports:** files here may import only files beside them (`./name`) and the theory module's public API (`@/theory`). Tests may also import `vitest` and `fast-check`. See [decision 0019](../../docs/decisions/0019-exercises-are-pure-like-theory.md).
- **Determinism:** the same ESLint rules as `src/theory/`: no `Math.random`, `Date`, `performance`, `crypto`, `**` or inexact Math functions. Times, when the engine needs them, arrive as arguments.
- **No browser or Node globals:** `tsconfig.pure.json` type-checks this folder with no DOM or Node types, as part of `pnpm typecheck`.
- **Coverage:** `pnpm test` fails below 100%, as for `src/theory/`.

## How it is built

- `levels.ts`: skills (`SKILLS`) and their level ladders (`LEVELS`) as data, a stable level catalog referenced by stored attempts. Each level carries its `exercise`, its `skillId`, and the id of its key pool. A level's id is stored with every attempt and never changes; its name is display only.
- `key-pool.ts`: named key pools (`KEY_POOLS`: major, minor, dorian, mixolydian, lydian and phrygian — 12 keys each). The order matters: keys are drawn by index.
- `question.ts`: `makeQuestion(levelId, seed)` dispatches on the level's exercise and gives a key, the items and the expected answers. From the seed's stream it draws the key from the level's named pool, then a separate seed for the exercise generator (sharing the first draw would tie the first item to the key), then, for one-note melody levels only, the degree, so that the tonic is not twice as likely as the others. See [decision 0018](../../docs/decisions/0018-questions-from-a-level-and-one-seed.md).
- `session-seeds.ts`: a session's question seeds, worked out from one session seed, so a test can fix one number.
- `engine.ts`: a session as a state machine. `reduceSession(session, event)` returns the next session and the effects the UI must carry out (`load`, `play`, `stop`, `record`); the engine never touches audio, storage or the clock. See [decision 0020](../../docs/decisions/0020-exercise-engine-state-machine.md).
- `marking.ts`: marks each answer against the one expected, as plain text, so the engine works for any answer vocabulary. A dictation answer is a degree with no octave, which is why octave is ignored.
- `recheck.ts`: `recheckAnswers` validates generator version, seed range, level id, optional exercise kind, regenerated key, answer count and level vocabulary, then regenerates the question and computes authoritative marks without trusting client flags. See [decision 0027](../../docs/decisions/0027-server-side-answer-rechecking.md).
- `summary.ts`: questions fully right, items right as a rounded percentage, and the confused pairs with their counts.
- `dictation.ts`: what the engine leaves to melodic dictation: its answer vocabulary (the mode's degrees), its tempo and cadence gap, and the notes behind each sound, including "Play my answer" in the octave nearest each asked note.
- `harmony.ts`: what the engine leaves to chords and progressions: its answer vocabulary (the level's numerals in scale order), its tempo (90 bpm, two beats per chord) and cadence gap, and the voiced chords behind each sound, including "Play my answer" voiced the same way as the question.

## How a session runs

| Phase                               | Event                            | Next phase                                        | Effects                     |
| ----------------------------------- | -------------------------------- | ------------------------------------------------- | --------------------------- |
| ready                               | start                            | loading                                           | load                        |
| loading                             | loaded                           | listening (question 1, first hearing)             | play cadence, then question |
| loading                             | loadFailed                       | ready, showing that loading failed                | –                           |
| loading                             | cancelLoad                       | ready, without an error                           | –                           |
| listening                           | playbackEnded (current playback) | answering; the first time, notes when             | –                           |
| answering, or listening to a replay | replay                           | listening; cadence or question count goes up by 1 | play                        |
| answering, or listening to a replay | enter                            | answer added; after the last item, feedback       | stop, record                |
| answering, or listening to a replay | erase                            | last answer removed                               | –                           |
| feedback                            | hear                             | feedback                                          | play                        |
| feedback                            | next                             | the next question, or the summary after the last  | play, or stop               |

Any other event is ignored: the same session comes back with no effects.

## Versioning

Each attempt stores `QUESTION_GENERATOR_VERSION`. It covers everything that decides a question: the key pools and their order, every level's generator settings, the order of draws, and the melody and progression generators. `question-goldens.test.ts` locks version 1's exact output, so any of those changes fails it until the version is bumped and the goldens regenerated in the same pull request. Renaming a level changes nothing.
