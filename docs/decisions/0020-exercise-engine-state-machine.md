# 0020. Run a session as a pure state machine that returns effects for the UI

- **Status:** Proposed
- **Date:** 2026-11-24
- **Decided by:** Luke, approving the agent's Phase 2 plan
- **Phase / brief:** Phase 2, PR 2 (exercise engine)

## Context

The Phase 2 brief asks for one general exercise engine: pure TypeScript beside the theory module, so the server can reuse it in Phase 4; a state machine where a state and an event give a new state plus effects such as "play cadence", which the UI runs; an answer vocabulary passed in, so Phase 3's roman numerals need no new engine; replays that keep the notes entered; and events that do not fit the current phase ignored rather than thrown, so double taps cannot crash a session.

## Decision

- **Shape:** `startSession(questions, vocabulary)` makes a session waiting for the Start tap. `reduceSession(session, event)` returns `{ session, effects }`. Sessions are plain readonly data; nothing is mutated.
- **Phases:** ready (with whether loading failed), loading, listening, answering, feedback, summary. Listening covers both the first hearing, when answers and replays are ignored, and replays, when they are accepted (the brief's default: answer buttons stay on during replays).
- **Events:** start, loaded, loadFailed, playbackEnded, replay (cadence or question, counted), enter, erase, hear (cadence, question or the answers given, in feedback, not counted), next.
- **Effects:** load, play (a named sound and a playback id), stop, record (a finished question's result). The engine names sounds; `dictation.ts` turns them into notes and the audio layer plays them.
- **Playback ids:** every play effect gets the next id, and a playbackEnded for any other id is ignored. `Player.play` resolves both when a sound finishes and when it is cut short, so without ids a cadence cut off by Replay phrase would switch answers back on while the phrase was still playing.
- **Time:** events carry `at`, milliseconds on a clock that only moves forward (`performance.now()` in the browser). The response time runs from the end of the first hearing to the last answer, rounded to whole milliseconds and never negative. The engine never reads a clock.
- **Marking:** each answer is compared with the expected one as text. A dictation answer is a degree without octave, so octave is ignored without any rule saying so. The answer is checked as soon as every item has one; the stop effect cuts off any replay still playing.
- **Summary:** questions fully right, items right as a whole percentage (halves rounded up), and each confused pair with its count, most frequent first, ties in vocabulary order.
- **Purity:** enforced by decision 0019's lint rules and no-DOM type-check, which already cover `src/exercises/`.

## Alternatives considered

- **A state-machine library such as XState:** a new dependency, and `AGENTS.md` rules out state-management libraries. The machine is small enough to read as one switch.
- **React's `useReducer`, with effects run in `useEffect`:** effects would run after the tap handler returns, and iPhone Safari only lets audio start inside the tap. The UI will run effects as soon as `reduceSession` returns them.
- **Have `Player.play` report whether it finished or was cut short:** a change to the Phase 1 audio API, and it would still not say which of two overlapping playbacks ended.
- **Count replays in feedback too:** the attempt is recorded when the answer is checked, and "Play correct" afterwards says nothing about how hard the question was.

## Consequences

- The UI must send `playbackEnded` with the id from the play effect, and pass `at` from one monotonic clock.
- Phase 3 can run chord progressions through the same engine with a roman-numeral vocabulary and its own timelines.
- `elementAt` is now exported from `@/theory`, because `src/exercises/` may import only the theory module's public API.
- A reload mid-session loses the session; each finished question is saved by the record effect (guest storage, PR 3).
