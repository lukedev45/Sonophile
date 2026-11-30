import type { MelodyLevel } from "@/exercises";
import { describeDegrees } from "./level-list";
import { primaryButton } from "./styles";

type Props = Readonly<{
  level: MelodyLevel;
  instrumentName: string;
  loading: boolean;
  loadFailed: boolean;
  onStart: () => void;
}>;

/** Before the first question: what to expect, and the Start button. */
export function StartScreen({
  level,
  instrumentName,
  loading,
  loadFailed,
  onStart,
}: Props) {
  const { length, degrees } = level.melody;
  const heard = length === 1 ? "one note" : `a melody of ${length} notes`;
  let label = "Start";
  if (loading) label = `Loading the ${instrumentName}…`;
  else if (loadFailed) label = "Try again";

  return (
    <section>
      <p className="text-gray-700">
        Each question plays a cadence that sets the key, then {heard}. Name each
        note by its scale degree: {describeDegrees(degrees, level.mode)}.{" "}
        {level.sessionLength} questions.
      </p>
      {loadFailed && (
        <p className="mt-4 text-red-700" role="alert">
          Couldn’t load the {instrumentName}. Check your connection and try
          again.
        </p>
      )}
      {/*
        Focused on arrival, so Enter or Space starts the session from the
        keyboard. The tap or key press is what lets the browser start audio.
      */}
      <button
        type="button"
        autoFocus
        className={`${primaryButton} mt-6 w-full gap-3 text-lg`}
        disabled={loading}
        aria-busy={loading}
        onClick={onStart}
      >
        {loading && (
          <span
            aria-hidden="true"
            className="size-5 animate-spin rounded-full border-2 border-white border-t-transparent"
          />
        )}
        {label}
      </button>
      {/* The first question waits here until every sample has loaded. */}
      <p
        className="mt-3 min-h-5 text-center text-sm text-gray-600"
        role="status"
      >
        {loading ? "The first time takes a few seconds." : ""}
      </p>
    </section>
  );
}
