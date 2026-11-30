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
 * All 12 dorian keys, circle-of-fifths order, fewest accidentals and zero
 * double accidentals. Ab dorian is chosen over G# dorian (6-accidental tie,
 * matching Eb minor's six-flat parent key signature).
 */
export const DORIAN_KEY_POOL: readonly Key[] = [
  "D dorian",
  "A dorian",
  "E dorian",
  "B dorian",
  "F# dorian",
  "C# dorian",
  "Ab dorian",
  "Eb dorian",
  "Bb dorian",
  "F dorian",
  "C dorian",
  "G dorian",
].map(parseKey);

/**
 * All 12 mixolydian keys, circle-of-fifths order, fewest accidentals and zero
 * double accidentals. Db mixolydian is chosen over C# mixolydian (6-accidental
 * tie, matching Gb major / Db major).
 */
export const MIXOLYDIAN_KEY_POOL: readonly Key[] = [
  "G mixolydian",
  "D mixolydian",
  "A mixolydian",
  "E mixolydian",
  "B mixolydian",
  "F# mixolydian",
  "Db mixolydian",
  "Ab mixolydian",
  "Eb mixolydian",
  "Bb mixolydian",
  "F mixolydian",
  "C mixolydian",
].map(parseKey);

/**
 * All 12 lydian keys, circle-of-fifths order, fewest accidentals and zero
 * double accidentals. B lydian is chosen over Cb lydian (6-accidental tie).
 */
export const LYDIAN_KEY_POOL: readonly Key[] = [
  "F lydian",
  "C lydian",
  "G lydian",
  "D lydian",
  "A lydian",
  "E lydian",
  "B lydian",
  "Gb lydian",
  "Db lydian",
  "Ab lydian",
  "Eb lydian",
  "Bb lydian",
].map(parseKey);

/**
 * All 12 phrygian keys, circle-of-fifths order, fewest accidentals and zero
 * double accidentals. Bb phrygian is chosen over A# phrygian (6-accidental tie).
 */
export const PHRYGIAN_KEY_POOL: readonly Key[] = [
  "E phrygian",
  "B phrygian",
  "F# phrygian",
  "C# phrygian",
  "G# phrygian",
  "D# phrygian",
  "Bb phrygian",
  "F phrygian",
  "C phrygian",
  "G phrygian",
  "D phrygian",
  "A phrygian",
].map(parseKey);

/**
 * Every named key pool a level can draw its keys from. Storing the pool's id on
 * each level keeps levels plain serialisable data.
 */
export const KEY_POOLS = {
  major: MAJOR_KEY_POOL,
  minor: MINOR_KEY_POOL,
  dorian: DORIAN_KEY_POOL,
  mixolydian: MIXOLYDIAN_KEY_POOL,
  lydian: LYDIAN_KEY_POOL,
  phrygian: PHRYGIAN_KEY_POOL,
} as const satisfies Readonly<Record<string, readonly Key[]>>;

export type KeyPoolId = keyof typeof KEY_POOLS;
