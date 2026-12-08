import type { QuestionResult, Sound } from "@/exercises";
import type { ExerciseAction } from "./exercise-controller";
import type { ExerciseCopy, ExerciseItem } from "./exercise-definition";
import { formatAnswer } from "./format-answer";
import { primaryButton, secondaryButton } from "./styles";

type Props = Readonly<{
  result: QuestionResult<ExerciseItem, string>;
  total: number;
  copy: ExerciseCopy;
  activeSound: Sound | null;
  send: (action: ExerciseAction) => void;
}>;

function feedbackPlayingLabel(
  activeSound: Sound | null,
  copy: ExerciseCopy,
): string | null {
  switch (activeSound) {
    case "cadence-then-question":
      return `Playing cadence, then ${copy.heardNoun}…`;
    case "question":
      return `Playing correct ${copy.shortcutNoun}…`;
    case "given":
      return "Playing your answer…";
    case "cadence":
      return "Playing cadence…";
    case null:
      return null;
  }
}

/** One question marked: each item right or wrong, the right answer under any wrong one. */
export function FeedbackScreen({
  result,
  total,
  copy,
  activeSound,
  send,
}: Props) {
  const { marks } = result;
  const right = marks.filter((mark) => mark.correct).length;
  const last = result.index + 1 === total;
  const nowPlaying = feedbackPlayingLabel(activeSound, copy);

  return (
    <section>
      <h2 className="text-lg font-semibold">
        Question {result.index + 1} of {total}
      </h2>
      <p className="mt-1 text-xl font-semibold" role="status">
        {result.fullyCorrect
          ? "All right!"
          : `${right} of ${marks.length} right`}
      </p>

      <ol
        className="mt-6 flex flex-wrap justify-center gap-2"
        aria-label="Marked answer"
      >
        {marks.map((mark, index) => (
          <li key={index} className="flex w-14 flex-col items-center gap-1">
            <span
              className={`flex h-12 min-w-12 items-center justify-center rounded-lg border-2 px-1 text-xl font-semibold ${
                mark.correct
                  ? "border-success-border bg-success-bg text-success-ink"
                  : "border-danger-border bg-danger-bg text-danger-ink"
              }`}
            >
              <span className="sr-only">
                {copy.itemLabel} {index + 1}: you answered{" "}
              </span>
              {formatAnswer(mark.given)}
            </span>
            {/* Short enough to sit under the box with five notes or four chords at 375 px. */}
            {mark.correct ? (
              <span className="text-sm font-medium text-success-ink">
                <span aria-hidden="true">✓</span>
                <span className="sr-only">, right</span>
              </span>
            ) : (
              <span className="text-sm font-medium text-danger-ink">
                <span aria-hidden="true">✗ </span>
                <span className="sr-only">, wrong: it </span>was{" "}
                {formatAnswer(mark.asked)}
              </span>
            )}
          </li>
        ))}
      </ol>

      <p
        className="mt-4 min-h-5 text-center text-xs font-semibold text-ink"
        aria-live="polite"
      >
        {nowPlaying !== null && (
          <span
            data-testid="playing-indicator"
            className="inline-flex items-center gap-2 rounded-full border border-accent bg-surface-subtle px-3 py-0.5"
          >
            <span
              aria-hidden="true"
              className="size-2 rounded-full bg-accent"
            />
            {nowPlaying}
          </span>
        )}
      </p>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          className={`${secondaryButton} ${
            activeSound === "question"
              ? "border-2 border-accent bg-surface-muted"
              : ""
          }`}
          aria-pressed={activeSound === "question"}
          onClick={() => send({ type: "hear", sound: "question" })}
        >
          Play correct
        </button>
        <button
          type="button"
          className={`${secondaryButton} ${
            activeSound === "given"
              ? "border-2 border-accent bg-surface-muted"
              : ""
          }`}
          aria-pressed={activeSound === "given"}
          onClick={() => send({ type: "hear", sound: "given" })}
        >
          Play my answer
        </button>
      </div>
      {/*
        Focused on arrival so Enter or Space advances naturally, while Tab +
        Enter still works normally on links and the replay buttons.
      */}
      <button
        type="button"
        autoFocus
        className={`${primaryButton} mt-4 w-full`}
        onClick={() => send({ type: "next" })}
      >
        {last ? "See results" : "Next question"}
      </button>

      <p className="mt-6 hidden text-center text-xs text-ink-muted sm:block">
        Keys: Enter goes on · C plays the cadence · R the correct{" "}
        {copy.shortcutNoun} · M your answer
      </p>
    </section>
  );
}
