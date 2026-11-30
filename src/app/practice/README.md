# src/app/practice

The practice pages: `/practice` lists every skill and its levels, and `/practice/[levelId]` runs a session (melodic dictation or chords and progressions) at one level, from the Start tap to the summary. Every level's page is built ahead of time; any other id is a 404.

## How it fits together

- `exercise-definition.ts`: one definition per exercise kind (`MELODY_EXERCISE` and `HARMONY_EXERCISE`) giving its question builder, vocabulary, tempo, timelines, stored attempt builder and screen wording. Everything that differs by exercise lives here, so the controller stays generic and none of the screens branch on the exercise.
- `exercise-controller.ts`: connects the pure engine (`@/exercises`) to the player (`@/audio`) and the guest store (`@/progress`) through the level's exercise definition. It sends an action to the engine and carries out the effects it returns at once: load, play, stop and record. It also turns what the player and the clock report back into engine events. React only renders the session and calls `send()`, so the wiring is tested with the fake player and no browser.
- `keyboard.ts`: maps a key press to an action, depending on the phase. Keys 1–7 match the degree number in the vocabulary — a scale degree (`3` enters `b3` in minor) or a chord's root (`1`–`6` enter `I`–`vi` when that chord is in the level; keys with no matching button do nothing). The page cancels a key's normal job only when it maps to something.
- `format-answer.ts`: renders stored flat signs (`b3`, `b6`, `b7`, `bVII`) with `♭` on screen while engine and stored text stay ASCII.
- `exercise.tsx`: owns the controller and the keyboard listener, and picks the screen for the phase: `start-screen.tsx`, `question-screen.tsx`, `feedback-screen.tsx` or `summary-screen.tsx`.
- `player-provider.tsx` and `layout.tsx`: one player for all practice pages, kept in the layout, which stays mounted between levels. The piano loads once, and one audio context serves every session.
- `level-list.ts`: a level's skill, its number on that skill's ladder, the next level in the same skill, its item count (`1 note`, `4 chords`), and its degree or chord summary.
- `../stop-on-leave.ts`: runs a callback when the page is left (`pagehide`) or hidden (`visibilitychange`). `exercise.tsx` uses it to stop playback and cancel any in-flight load, and calls `controller.dispose()` on unmount, since the player outlives the exercise.
- `apple-mobile.ts` and `silent-switch-hint.tsx`: "No sound? Check your phone isn't on silent." on iPhone and iPad, from the start screen until the first answer.

## Rules that matter

- **Effects run inside the tap.** `send()` carries out effects before it returns, so the Start tap's `load` creates the audio context inside the tap itself, which iPhone Safari requires. Effects must never be moved into a React `useEffect`.
- **Old callbacks are dropped.** Each playback's end carries its playback id, and `restart()` (Again), `cancelOnLeave()` (when loading) and `dispose()` drop callbacks from an old or cancelled load/session so a detached session never plays audio.
- **Sound never plays where the question can't be seen.** It stops when the exercise closes and when the page is left or hidden (another tab or app, or the phone locking), within about 0.2 s: Tone.js schedules 0.1 s ahead, then the fade takes 50 ms. Stopping ends the playback, so answers and replays are on when the person returns, and a replay tap resumes the sound. Leaving during loading returns cleanly to the start screen instead of playing in the background.
- **The first question waits for the instrument.** The engine stays in its loading phase until `player.load()` resolves, which is after every sample has loaded.
- **Times come from outside.** The engine never reads a clock. The controller stamps answers and playback ends with `performance.now()`, and attempts with `new Date()`.
- **375 px wide:** equal-width answer buttons fit up to seven buttons in one row (`7` degree buttons at about 45 × 56 px, or `3`–`6` chord buttons at 54–112 × 56 px), and every button is at least 44 px tall.

## Keyboard

| Phase                               | Keys                                                                                                               |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Start                               | Enter or Space on the Start button, which has focus                                                                |
| Answering, or listening to a replay | 1–7 answer (by degree or chord root), Backspace deletes, C replays the cadence, R the phrase, chord or progression |
| Feedback                            | Enter or Space on the focused Next question button, C plays the cadence, R the correct answer, M your answer       |

Enter and Space are never intercepted globally, so Tab + Enter works on links and buttons in every phase. Held keys don't repeat. Ctrl, Cmd and Alt combinations are left to the browser.
