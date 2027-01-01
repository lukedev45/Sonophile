import {
  DICTATION_BPM,
  dictationTimeline,
  HARMONY_BPM,
  type HarmonyQuestion,
  harmonyTimeline,
  makeQuestion,
  type MelodyQuestion,
  type Sound,
} from "@/exercises";
import { formatKey, type Timeline } from "@/theory";

export type TasterMode = "melody" | "harmony";

export type TasterSample = Readonly<{
  mode: TasterMode;
  question: MelodyQuestion | HarmonyQuestion;
  vocabulary: readonly string[];
  expected: string;
  keyName: string;
  replayNoun: "note" | "chord";
}>;

export type TasterAudio = Readonly<{
  timeline: Timeline;
  bpm: number;
}>;

const MELODY_VOCABULARY = ["1", "3", "5"] as const;
const HARMONY_VOCABULARY = ["I", "IV", "V"] as const;

/**
 * Generates a single deterministic taster question for the landing page using
 * the same pure Level 1 generators as `/practice`, without touching storage.
 */
export function tasterQuestion(mode: TasterMode, seed: number): TasterSample {
  const levelId = mode === "melody" ? "melody-major-1" : "harmony-major-1";
  const question = makeQuestion(levelId, seed);
  const expected = question.answers[0];
  if (expected === undefined) {
    throw new Error(`Taster question for ${levelId} had no expected answer`);
  }

  return {
    mode,
    question,
    vocabulary: mode === "melody" ? MELODY_VOCABULARY : HARMONY_VOCABULARY,
    expected,
    keyName: formatKey(question.key),
    replayNoun: mode === "melody" ? "note" : "chord",
  };
}

/**
 * Builds the playback timeline and tempo for a taster sound, delegating to the
 * same exercise timeline builders used in full practice sessions.
 */
export function tasterTimeline(
  question: MelodyQuestion | HarmonyQuestion,
  sound: Sound,
  given?: readonly string[],
): TasterAudio {
  if (question.exercise === "melody") {
    return {
      timeline: dictationTimeline(sound, question, given ?? []),
      bpm: DICTATION_BPM,
    };
  }
  return {
    timeline: harmonyTimeline(sound, question, given ?? []),
    bpm: HARMONY_BPM,
  };
}
