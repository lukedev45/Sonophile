import type { MelodyRecipe, ModeName } from "@/theory";
import type { KeyPoolId } from "./key-pool";

/** Questions in one session at one level. */
export const SESSION_LENGTH = 10;

/** The kinds of exercise a level can run. Widens when harmony arrives. */
export type ExerciseKind = "melody";

/** Stable identifiers for each skill, shaped like the future `skills` table. */
export type SkillId = "melody-major";

type LevelBase = Readonly<{
  id: string;
  skillId: SkillId;
  name: string;
  sessionLength: number;
  /** The named pool each question draws its key from. */
  keyPool: KeyPoolId;
}>;

/**
 * A melodic dictation level: a melody recipe by degree number, applied in each
 * question's key.
 */
export type MelodyLevel = LevelBase &
  Readonly<{
    exercise: "melody";
    mode: ModeName;
    /** Melody settings by degree number, applied in each question's key. */
    melody: MelodyRecipe;
  }>;

/**
 * A level of a skill ladder, shaped like a row of the future `lessons` table.
 * The id is stored with every attempt, so it never changes once released; the
 * name is for display only and can be reworded freely.
 *
 * Changing a level's generator settings or key pool changes the questions its
 * seeds give, so it needs a new QUESTION_GENERATOR_VERSION (see question.ts).
 */
export type Level = MelodyLevel;

/**
 * A skill and its levels in order, shaped like the future `skills` table.
 * `name` is the heading on `/practice`; `shortName` prefixes level page titles
 * (for example "Major melody 3: All seven").
 */
export type Skill = Readonly<{
  id: SkillId;
  name: string;
  shortName: string;
  levels: readonly Level[];
}>;

const ALL = [1, 2, 3, 4, 5, 6, 7] as const;

// The scale from the tonic up to the tonic an octave above.
const TONIC_TO_OCTAVE = { low: 0, high: 7 } as const;

// One-note levels have no moves, but the settings require a largest move.
// Any value gives the same questions (question.test.ts checks this).
const NO_MOVES = 1;

/**
 * The major-key dictation ladder, easiest first. The degree set widens on
 * single notes, then phrases get longer, then leaps and notes below the tonic
 * arrive. Stepwise phrases come after all seven degrees, because stepping needs
 * neighbouring degrees, which 1, 3 and 5 alone do not have.
 */
const MELODY_MAJOR_LEVELS: readonly MelodyLevel[] = [
  {
    id: "melody-major-1",
    skillId: "melody-major",
    exercise: "melody",
    mode: "major",
    keyPool: "major",
    name: "Home notes: 1, 3, 5",
    sessionLength: SESSION_LENGTH,
    melody: {
      length: 1,
      degrees: [1, 3, 5],
      range: TONIC_TO_OCTAVE,
      maxMove: NO_MOVES,
    },
  },
  {
    id: "melody-major-2",
    skillId: "melody-major",
    exercise: "melody",
    mode: "major",
    keyPool: "major",
    name: "First five",
    sessionLength: SESSION_LENGTH,
    melody: {
      length: 1,
      degrees: [1, 2, 3, 4, 5],
      range: TONIC_TO_OCTAVE,
      maxMove: NO_MOVES,
    },
  },
  {
    id: "melody-major-3",
    skillId: "melody-major",
    exercise: "melody",
    mode: "major",
    keyPool: "major",
    name: "All seven",
    sessionLength: SESSION_LENGTH,
    melody: {
      length: 1,
      degrees: ALL,
      range: TONIC_TO_OCTAVE,
      maxMove: NO_MOVES,
    },
  },
  {
    id: "melody-major-4",
    skillId: "melody-major",
    exercise: "melody",
    mode: "major",
    keyPool: "major",
    name: "Two-note steps",
    sessionLength: SESSION_LENGTH,
    melody: {
      length: 2,
      degrees: ALL,
      range: TONIC_TO_OCTAVE,
      maxMove: 1,
      startDegrees: [1, 3, 5],
    },
  },
  {
    id: "melody-major-5",
    skillId: "melody-major",
    exercise: "melody",
    mode: "major",
    keyPool: "major",
    name: "Three-note steps",
    sessionLength: SESSION_LENGTH,
    melody: {
      length: 3,
      degrees: ALL,
      range: TONIC_TO_OCTAVE,
      maxMove: 1,
      startDegrees: [1, 3, 5],
    },
  },
  {
    id: "melody-major-6",
    skillId: "melody-major",
    exercise: "melody",
    mode: "major",
    keyPool: "major",
    name: "Four notes home",
    sessionLength: SESSION_LENGTH,
    melody: {
      length: 4,
      degrees: ALL,
      range: TONIC_TO_OCTAVE,
      maxMove: 1,
      endDegrees: [1],
    },
  },
  {
    id: "melody-major-7",
    skillId: "melody-major",
    exercise: "melody",
    mode: "major",
    keyPool: "major",
    name: "Five notes, small skips",
    sessionLength: SESSION_LENGTH,
    melody: {
      length: 5,
      degrees: ALL,
      range: TONIC_TO_OCTAVE,
      maxMove: 2,
    },
  },
  {
    id: "melody-major-8",
    skillId: "melody-major",
    exercise: "melody",
    mode: "major",
    keyPool: "major",
    name: "Below the tonic",
    sessionLength: SESSION_LENGTH,
    melody: {
      length: 5,
      degrees: ALL,
      range: { low: -3, high: 7 },
      maxMove: 4,
    },
  },
];

/** Every skill and its levels, in the order `/practice` shows them. */
export const SKILLS: readonly Skill[] = [
  {
    id: "melody-major",
    name: "Melody: major",
    shortName: "Major melody",
    levels: MELODY_MAJOR_LEVELS,
  },
];

/** Every level across all skills, in skill order. */
export const LEVELS: readonly Level[] = SKILLS.flatMap((skill) => skill.levels);

/** A level id that is not in LEVELS. `levelId` is the id that was asked for. */
export class UnknownLevelError extends Error {
  readonly levelId: string;

  constructor(levelId: string) {
    super(`There is no level with the id ${JSON.stringify(levelId)}`);
    this.name = "UnknownLevelError";
    this.levelId = levelId;
  }
}

/** The level with this id. Throws an UnknownLevelError if there is none. */
export function levelById(id: string): Level {
  const level = LEVELS.find((candidate) => candidate.id === id);
  if (level === undefined) throw new UnknownLevelError(id);
  return level;
}
