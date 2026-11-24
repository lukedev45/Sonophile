import { type Key, parseKey } from "@/theory";

/**
 * The keys dictation questions are set in: all 12 major keys, with the
 * spelling musicians usually use (F# rather than Gb, Db rather than C#).
 *
 * Each question draws its key by index, so changing this list or its order
 * changes the questions seeds give, and needs a new QUESTION_GENERATOR_VERSION.
 */
export const MAJOR_KEY_POOL: readonly Key[] = [
  "C major",
  "G major",
  "D major",
  "A major",
  "E major",
  "B major",
  "F# major",
  "Db major",
  "Ab major",
  "Eb major",
  "Bb major",
  "F major",
].map(parseKey);
