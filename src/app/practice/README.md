# src/app/practice

The practice pages: `/practice` lists the levels, and `/practice/[levelId]` runs a dictation session at one level, from the Start tap to the summary. Every level's page is built ahead of time; any other id is a 404.

## How it fits together

- `exercise-controller.ts`: connects the pure engine (`@/exercises`) to the player (`@/audio`) and the guest store (`@/progress`). It sends an action to the engine and carries out the effects it returns at once: load, play, stop and record. It also turns what the player and the clock report back into engine events. React only renders the session and calls `send()`, so the wiring is tested with the fake player and no browser.
- `keyboard.ts`: maps a key press to an action, depending on the phase. The page cancels a key's normal job only when it maps to something.
- `exercise.tsx`: owns the controller and the keyboard listener, and picks the screen for the phase: `start-screen.tsx`, `question-screen.tsx`, `feedback-screen.tsx` or `summary-screen.tsx`.
- `player-provider.tsx` and `layout.tsx`: one player for all practice pages, kept in the layout, which stays mounted between levels. The piano loads once, and one audio context serves every session.
- `level-list.ts`: a level's number on the ladder and the level after it.

## Rules that matter

- **Effects run inside the tap.** `send()` carries out effects before it returns, so the Start tap's `load` creates the audio context inside the tap itself, which iPhone Safari requires. Effects must never be moved into a React `useEffect`.
- **Old callbacks are dropped.** Each playback's end carries its playback id, and `restart()` (Again) drops callbacks from the session it replaced, whose ids would otherwise clash with the new one's.
- **Times come from outside.** The engine never reads a clock. The controller stamps answers and playback ends with `performance.now()`, and attempts with `new Date()`.
- **375 px wide:** seven degree buttons fit in one row at about 46 × 56 px, and every button is at least 44 px tall.

## Keyboard

| Phase                               | Keys                                                                   |
| ----------------------------------- | ---------------------------------------------------------------------- |
| Start                               | Enter or Space on the Start button, which has focus                    |
| Answering, or listening to a replay | 1–7 answer, Backspace deletes, C replays the cadence, R the phrase     |
| Feedback                            | Enter goes on, C plays the cadence, R the correct phrase (not counted) |

Held keys don't repeat. Ctrl, Cmd and Alt combinations are left to the browser.
