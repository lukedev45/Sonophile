import type { DictationSession, ExerciseAction } from "./exercise-controller";

/** The parts of a keydown event the shortcuts look at. */
export type KeyPress = Readonly<{
  key: string;
  repeat: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}>;

/**
 * The desktop shortcut for a key press in this phase, or undefined to leave
 * the key to the browser. The page cancels a key's normal job only when this
 * returns an action, so Enter in feedback goes to the next question rather
 * than pressing whichever button has focus.
 *
 * - Answering, or listening to a replay: an answer from the vocabulary (1-7),
 *   Backspace deletes the last one, C replays the cadence, R the phrase.
 * - Feedback: Enter goes on, C plays the cadence, R the correct phrase.
 * - Anywhere else, nothing: before the start and in the summary, Enter and
 *   Space belong to the focused button.
 */
export function keyAction(
  press: KeyPress,
  phase: DictationSession["phase"]["name"],
  vocabulary: readonly string[],
): ExerciseAction | undefined {
  // A held key repeats: it must not enter an answer twice. Ctrl, Cmd and Alt
  // combinations (Ctrl+R reloads) stay the browser's.
  if (press.repeat || press.ctrlKey || press.metaKey || press.altKey) {
    return undefined;
  }
  const letter = press.key.toLowerCase();

  switch (phase) {
    case "listening":
    case "answering":
      if (vocabulary.includes(press.key)) {
        return { type: "enter", answer: press.key };
      }
      if (press.key === "Backspace") return { type: "erase" };
      if (letter === "c") return { type: "replay", sound: "cadence" };
      if (letter === "r") return { type: "replay", sound: "question" };
      return undefined;
    case "feedback":
      if (press.key === "Enter") return { type: "next" };
      if (letter === "c") return { type: "hear", sound: "cadence" };
      if (letter === "r") return { type: "hear", sound: "question" };
      return undefined;
    default:
      return undefined;
  }
}
