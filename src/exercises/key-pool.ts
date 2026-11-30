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

/**
 * All 12 natural minor keys, circle-of-fifths order. Eb minor is chosen over
 * D# minor (both six accidentals; Eb minor also keeps its V chord free of
 * double sharps).
 *
 * Each question draws its key by index, so changing this list or its order
 * changes the questions seeds give, and needs a new QUESTION_GENERATOR_VERSION.
 */
export const MINOR_KEY_POOL: readonly Key[] = [
  "A minor",
  "E minor",
  "B minor",
  "F# minor",
  "C# minor",
  "G# minor",
  "Eb minor",
  "Bb minor",
  "F minor",
  "C minor",
  "G minor",
  "D minor",
].map(parseKey);

/**
 * Every named key pool a level can draw its keys from. Storing the pool's id on
 * each level keeps levels plain serialisable data.
 */
export const KEY_POOLS = {
  major: MAJOR_KEY_POOL,
  minor: MINOR_KEY_POOL,
} as const satisfies Readonly<Record<string, readonly Key[]>>;

export type KeyPoolId = keyof typeof KEY_POOLS;
