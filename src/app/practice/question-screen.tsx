import { useEffect, useRef } from "react";
import type { CurrentQuestion, Sound } from "@/exercises";
import type { ExerciseAction } from "./exercise-controller";
import type { ExerciseCopy } from "./exercise-definition";
import { answerButtonLabel, formatAnswer } from "./format-answer";
import { describeAnswerKeys } from "./keyboard";
import { secondaryButton } from "./styles";

type Props = Readonly<{
  itemCount: number;
  current: CurrentQuestion<string>;
  total: number;
  vocabulary: readonly string[];
  copy: ExerciseCopy;
  activeSound: Sound | null;
  send: (action: ExerciseAction) => void;
}>;

function playingLabel(
  activeSound: Sound | null,
  copy: ExerciseCopy,
): string | null {
  switch (activeSound) {
    case "cadence-then-question":
      return `Playing cadence, then ${copy.heardNoun}…`;
    case "cadence":
      return "Playing cadence…";
    case "question":
      return `Playing ${copy.heardNoun}…`;
    case "given":
      return "Playing your answer…";
    case null:
      return null;
  }
}

/**
 * Hearing and answering one question. Answers and replays switch on when the
 * first hearing ends, and stay on during replays.
 */
export function QuestionScreen({
  itemCount,
  current,
  total,
  vocabulary,
  copy,
  activeSound,
  send,
}: Props) {
  const heard = current.heardAt !== null;
  const { entries } = current;
  const headingRef = useRef<HTMLHeadingElement | null>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, [current.index]);

  const nowPlaying = playingLabel(activeSound, copy);
  const replayingCadence = heard && activeSound === "cadence";
  const replayingQuestion = heard && activeSound === "question";

  return (
    <section>
      <h2
        ref={headingRef}
        tabIndex={-1}
        className="text-lg font-semibold focus:outline-none"
      >
        Question {current.index + 1} of {total}
      </h2>
      <p className="mt-1 text-ink-secondary" aria-live="polite">
        <span className="sr-only">
          Question {current.index + 1} of {total}.{" "}
        </span>
        {nowPlaying ??
          (heard
            ? copy.prompt
            : `Listen: the cadence, then ${copy.heardNoun}.`)}
      </p>
      {nowPlaying !== null && (
        <p
          data-testid="playing-indicator"
          className="mt-2 inline-flex items-center gap-2 rounded-full border border-accent bg-surface-subtle px-3 py-0.5 text-xs font-semibold text-ink"
        >
          <span aria-hidden="true" className="size-2 rounded-full bg-accent" />
          {nowPlaying}
        </p>
      )}

      <div className="mt-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          className={`${secondaryButton} ${
            replayingCadence ? "border-2 border-accent bg-surface-muted" : ""
          }`}
          aria-pressed={replayingCadence}
          disabled={!heard}
          onClick={() => send({ type: "replay", sound: "cadence" })}
        >
          Replay cadence
        </button>
        <button
          type="button"
          className={`${secondaryButton} ${
            replayingQuestion ? "border-2 border-accent bg-surface-muted" : ""
          }`}
          aria-pressed={replayingQuestion}
          disabled={!heard}
          onClick={() => send({ type: "replay", sound: "question" })}
        >
          {copy.replayLabel}
        </button>
      </div>

      <ol
        className="mt-6 flex flex-wrap justify-center gap-2"
        aria-label="Your answer"
      >
        {Array.from({ length: itemCount }, (_, index) => {
          const entry = entries[index];
          const next = index === entries.length;
          return (
            <li
              key={index}
              className={`flex h-12 min-w-12 items-center justify-center rounded-lg border-2 bg-surface px-1 text-xl font-semibold text-ink ${
                next ? "border-accent" : "border-border"
              }`}
            >
              <span className="sr-only">
                {copy.itemLabel} {index + 1}:{" "}
              </span>
              {entry !== undefined ? (
                formatAnswer(entry)
              ) : (
                <span className="sr-only">not answered</span>
              )}
            </li>
          );
        })}
      </ol>

      {/* Auto-fit fits 7 buttons in one row at 375 px and wraps cleanly at 200% text zoom. */}
      <div
        role="group"
        aria-label="Answer choices"
        className="mt-6 grid grid-cols-[repeat(auto-fit,minmax(2.75rem,1fr))] gap-1.5"
      >
        {vocabulary.map((answer) => (
          <button
            key={answer}
            type="button"
            aria-label={answerButtonLabel(answer)}
            className="min-h-14 touch-manipulation rounded-lg bg-accent px-1 py-2 text-xl font-semibold text-accent-ink hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-40"
            disabled={!heard}
            onClick={() => send({ type: "enter", answer })}
          >
            {formatAnswer(answer)}
          </button>
        ))}
      </div>
      <button
        type="button"
        aria-label="Delete answer"
        className={`${secondaryButton} mt-2 w-full`}
        disabled={!heard || entries.length === 0}
        onClick={() => send({ type: "erase" })}
      >
        Delete
      </button>

      <p className="mt-6 hidden text-center text-xs text-ink-muted sm:block">
        Keys: {describeAnswerKeys(vocabulary)} answer · Backspace deletes · C
        replays the cadence · R the {copy.shortcutNoun}
      </p>
    </section>
  );
}
