import type { Level } from "@/exercises";
import { primaryButton } from "./styles";

type Props = Readonly<{
  level: Level;
  loading: boolean;
  loadFailed: boolean;
  onStart: () => void;
}>;

/** Before the first question: what to expect, and the Start button. */
export function StartScreen({ level, loading, loadFailed, onStart }: Props) {
  const { length } = level.melody;
  const heard = length === 1 ? "one note" : `a melody of ${length} notes`;
  let label = "Start";
  if (loading) label = "Loading the piano…";
  else if (loadFailed) label = "Try again";

  return (
    <section>
      <p className="text-gray-700">
        Each question plays a cadence that sets the key, then {heard}. Name each
        note by its scale degree, 1 to 7. {level.sessionLength} questions.
      </p>
      {loadFailed && (
        <p className="mt-4 text-red-700" role="alert">
          Couldn’t load the piano. Check your connection and try again.
        </p>
      )}
      {/*
        Focused on arrival, so Enter or Space starts the session from the
        keyboard. The tap or key press is what lets the browser start audio.
      */}
      <button
        type="button"
        autoFocus
        className={`${primaryButton} mt-6 w-full text-lg`}
        disabled={loading}
        onClick={onStart}
      >
        {label}
      </button>
    </section>
  );
}
