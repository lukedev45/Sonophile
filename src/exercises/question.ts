import {
  type Chord,
  createRandom,
  type DegreeNumber,
  formatRomanNumeral,
  formatScaleDegree,
  generateMelody,
  generateProgression,
  type Key,
  type MelodyNote,
  type MelodyRecipe,
  melodySettings,
  progressionSettings,
  type Random,
} from "@/theory";
import { KEY_POOLS } from "./key-pool";
import {
  type HarmonyLevel,
  type Level,
  levelById,
  type MelodyLevel,
} from "./levels";

/**
 * Bump this whenever a level id and seed could give a different question: a
 * change to a key pool or its order, to any level's generator settings, to the
 * order of random draws below, or to the melody or progression generators
 * (MELODY_GENERATOR_VERSION and PROGRESSION_GENERATOR_VERSION). Every stored
 * attempt records this number, so a server can regenerate the question it was
 * asked. Golden tests lock version 1's exact output.
 */
export const QUESTION_GENERATOR_VERSION = 1;

/**
 * One question, as a sequence: a key, the items played, and the answer
 * expected for each item, in order. A single note is a sequence of length one.
 * It is fully determined by its level id, seed and generator version.
 */
export type Question<Item, Answer extends string> = Readonly<{
  levelId: string;
  seed: number;
  generatorVersion: number;
  key: Key;
  items: readonly Item[];
  answers: readonly Answer[];
}>;

/** A dictation question: notes, each answered by its degree ("1" to "7", "b3"...). */
export type MelodyQuestion = Question<MelodyNote, string> &
  Readonly<{ exercise: "melody" }>;

/** A harmony question: chords, each answered by its roman numeral ("I", "IV"...). */
export type HarmonyQuestion = Question<Chord, string> &
  Readonly<{ exercise: "harmony" }>;

/** Any question produced by makeQuestion. */
export type ExerciseQuestion = MelodyQuestion | HarmonyQuestion;

// Whether some scale position from `low` to `high` has this degree number.
function inRange(degree: DegreeNumber, range: MelodyRecipe["range"]): boolean {
  for (let position = range.low; position <= range.high; position += 1) {
    if ((((position % 7) + 7) % 7) + 1 === degree) return true;
  }
  return false;
}

/**
 * For a one-note question, picks the degree first, evenly among those the
 * level allows, and lets the generator choose its octave. The generator alone
 * picks evenly by position, and a range of 0 to 7 holds the tonic twice, so
 * left to itself it would make 1 the answer half the time in a level of 1, 3
 * and 5.
 */
function withEvenDegree(recipe: MelodyRecipe, random: Random): MelodyRecipe {
  const candidates = recipe.degrees.filter(
    (degree) =>
      (recipe.startDegrees?.includes(degree) ?? true) &&
      (recipe.endDegrees?.includes(degree) ?? true) &&
      inRange(degree, recipe.range),
  );
  // No degree fits: leave the settings alone, and the generator throws a
  // MelodySettingsError saying why.
  if (candidates.length === 0) return recipe;
  return { ...recipe, startDegrees: [random.pick(candidates)] };
}

function melodyQuestionForLevel(
  level: MelodyLevel,
  seed: number,
): MelodyQuestion {
  const random = createRandom(seed);
  const key = random.pick(KEY_POOLS[level.keyPool]);
  // 31 random bits: always a valid seed, from 0 to MAX_SEED.
  const melodySeed = random.next() >>> 1;
  const recipe =
    level.melody.length === 1
      ? withEvenDegree(level.melody, random)
      : level.melody;
  const melody = generateMelody(melodySettings(key, recipe), melodySeed);

  return {
    exercise: "melody",
    levelId: level.id,
    seed,
    generatorVersion: QUESTION_GENERATOR_VERSION,
    key,
    items: melody.notes,
    answers: melody.notes.map((note) => formatScaleDegree(note.degree)),
  };
}

function harmonyQuestionForLevel(
  level: HarmonyLevel,
  seed: number,
): HarmonyQuestion {
  const random = createRandom(seed);
  const key = random.pick(KEY_POOLS[level.keyPool]);
  // 31 random bits: always a valid seed, from 0 to MAX_SEED.
  const progressionSeed = random.next() >>> 1;
  const progression = generateProgression(
    progressionSettings(key, level.progression),
    progressionSeed,
  );

  return {
    exercise: "harmony",
    levelId: level.id,
    seed,
    generatorVersion: QUESTION_GENERATOR_VERSION,
    key,
    items: progression.chords,
    answers: progression.chords.map(formatRomanNumeral),
  };
}

/**
 * The question a level's settings and a seed give. makeQuestion looks the
 * level up by id; this takes the level itself, so tests can try settings that
 * are not in LEVELS.
 *
 * Dispatches on the level's exercise. Draws, in order, from the seed's own
 * stream:
 *
 * 1. The key, from the level's named key pool.
 * 2. A separate seed for the exercise's generator. The generator starts its own
 *    stream from whatever seed it is given; given this question's seed, its
 *    first draw would be the same number that picked the key, tying the
 *    first item to the key (every C major question in a one-note level would
 *    be the low tonic).
 * 3. One-note melody levels only: the degree (see withEvenDegree).
 *
 * Throws a settings error before generating anything if the level's settings
 * cannot be satisfied in the key, and a RangeError for an invalid seed.
 */
export function questionForLevel(
  level: MelodyLevel,
  seed: number,
): MelodyQuestion;
export function questionForLevel(
  level: HarmonyLevel,
  seed: number,
): HarmonyQuestion;
export function questionForLevel(level: Level, seed: number): ExerciseQuestion;
export function questionForLevel(level: Level, seed: number): ExerciseQuestion {
  switch (level.exercise) {
    case "melody":
      return melodyQuestionForLevel(level, seed);
    case "harmony":
      return harmonyQuestionForLevel(level, seed);
  }
}

/**
 * The question for a level id and a seed. The same level and seed always give
 * the same question, in every browser and in Node, so a server can regenerate
 * it to check an answer. Throws an UnknownLevelError for an unknown level id.
 */
export function makeQuestion(levelId: string, seed: number): ExerciseQuestion {
  return questionForLevel(levelById(levelId), seed);
}
