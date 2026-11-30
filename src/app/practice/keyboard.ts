import { parseRomanNumeral, parseScaleDegree } from "@/theory";
import type { ExerciseAction, ExerciseSession } from "./exercise-controller";

/** The parts of a keydown event the shortcuts look at. */
export type KeyPress = Readonly<{
  key: string;
  repeat: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}>;

// Scale degrees (1, b3, #4) and roman numerals (I, IV, vi, bVII) are disjoint,
// so one helper finds the 1–7 degree number behind either answer kind.
function answerDegreeNumber(answer: string): number | undefined {
  try {
    return parseScaleDegree(answer).number;
  } catch {
    try {
      return parseRomanNumeral(answer).root.number;
    } catch {
      return undefined;
    }
  }
}

// Matches keys 1–7 to the vocabulary answer with that degree number: key 3
// enters "3" in major, "b3" in minor, or "iii" in harmony when present.
function answerForNumberKey(
  key: string,
  vocabulary: readonly string[],
): string | undefined {
  if (!/^[1-7]$/.test(key)) return undefined;
  const target = Number(key);
  return vocabulary.find((answer) => answerDegreeNumber(answer) === target);
}

/**
 * Summarises which number keys pick an answer from this vocabulary:
 * `"1–7"` for all seven degrees, `"1–6"` for all six chords, `"1, 4, 5"` for
 * I, IV and V.
 */
export function describeAnswerKeys(vocabulary: readonly string[]): string {
  const numbers = [
    ...new Set(
      vocabulary
        .map(answerDegreeNumber)
        .filter((value): value is number => value !== undefined),
    ),
  ].sort((a, b) => a - b);
  const first = numbers[0];
  const last = numbers.at(-1);
  if (first === undefined || last === undefined) return "";
  if (numbers.length === 1) return String(first);
  const contiguous =
    numbers.length >= 3 &&
    numbers.every(
      (number, index) =>
        index === 0 || number === (numbers[index - 1] ?? 0) + 1,
    );
  return contiguous ? `${first}–${last}` : numbers.join(", ");
}

/**
 * The desktop shortcut for a key press in this phase, or undefined to leave
 * the key to the browser. The page cancels a key's normal job only when this
 * returns an action. Enter and Space are never intercepted: Start, Next
 * question, buttons and links keep their normal keyboard behaviour.
 *
 * - Answering, or listening to a replay: keys 1–7 pick the matching degree or
 *   chord root from the vocabulary, Backspace deletes the last one, C replays
 *   the cadence, R the question.
 * - Feedback: C plays the cadence, R the correct question, M the answer given.
 *   Next question has focus on arrival, so Enter or Space advances naturally.
 * - Anywhere else, nothing: before the start and in the summary, Enter and
 *   Space belong to the focused button.
 */
export function keyAction(
  press: KeyPress,
  phase: ExerciseSession["phase"]["name"],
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
    case "answering": {
      const answer = answerForNumberKey(press.key, vocabulary);
      if (answer !== undefined) {
        return { type: "enter", answer };
      }
      if (press.key === "Backspace") return { type: "erase" };
      if (letter === "c") return { type: "replay", sound: "cadence" };
      if (letter === "r") return { type: "replay", sound: "question" };
      return undefined;
    }
    case "feedback":
      if (letter === "c") return { type: "hear", sound: "cadence" };
      if (letter === "r") return { type: "hear", sound: "question" };
      if (letter === "m") return { type: "hear", sound: "given" };
      return undefined;
    default:
      return undefined;
  }
}
