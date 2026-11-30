import type { CurrentQuestion, Question } from "@/exercises";
import type { MelodyNote } from "@/theory";
import type { ExerciseAction } from "./exercise-controller";
import { formatAnswer } from "./format-answer";
import { secondaryButton } from "./styles";

type Props = Readonly<{
  question: Question<MelodyNote, string>;
  current: CurrentQuestion<string>;
  total: number;
  vocabulary: readonly string[];
  send: (action: ExerciseAction) => void;
}>;

/**
 * Hearing and answering one question. Answers and replays switch on when the
 * first hearing ends, and stay on during replays.
 */
export function QuestionScreen({
  question,
  current,
  total,
  vocabulary,
  send,
}: Props) {
  const heard = current.heardAt !== null;
  const { entries } = current;

  return (
    <section>
      <h2 className="text-lg font-semibold">
        Question {current.index + 1} of {total}
      </h2>
      <p className="mt-1 text-gray-600" aria-live="polite">
        {heard
          ? "Name each note by its scale degree."
          : "Listen: the cadence, then the melody."}
      </p>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          className={secondaryButton}
          disabled={!heard}
          onClick={() => send({ type: "replay", sound: "cadence" })}
        >
          Replay cadence
        </button>
        <button
          type="button"
          className={secondaryButton}
          disabled={!heard}
          onClick={() => send({ type: "replay", sound: "question" })}
        >
          Replay phrase
        </button>
      </div>

      <ol className="mt-6 flex justify-center gap-2" aria-label="Your answer">
        {question.items.map((_, index) => {
          const entry = entries[index];
          const next = index === entries.length;
          return (
            <li
              key={index}
              className={`flex h-12 min-w-12 items-center justify-center rounded-lg border-2 px-1 text-xl font-semibold ${
                next ? "border-black" : "border-gray-300"
              }`}
            >
              <span className="sr-only">Note {index + 1}: </span>
              {entry !== undefined ? (
                formatAnswer(entry)
              ) : (
                <span className="sr-only">not answered</span>
              )}
            </li>
          );
        })}
      </ol>

      {/* Seven columns fit a 375 px screen at about 45 px each. */}
      <div className="mt-6 grid grid-cols-7 gap-1">
        {vocabulary.map((answer) => (
          <button
            key={answer}
            type="button"
            className="h-14 touch-manipulation rounded-lg bg-black text-xl font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
            disabled={!heard}
            onClick={() => send({ type: "enter", answer })}
          >
            {formatAnswer(answer)}
          </button>
        ))}
      </div>
      <button
        type="button"
        className={`${secondaryButton} mt-2 w-full`}
        disabled={!heard || entries.length === 0}
        onClick={() => send({ type: "erase" })}
      >
        Delete
      </button>

      <p className="mt-6 hidden text-center text-xs text-gray-500 sm:block">
        Keys: 1–7 answer · Backspace deletes · C replays the cadence · R the
        phrase
      </p>
    </section>
  );
}
