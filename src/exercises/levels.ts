import type { MelodyRecipe, ModeName, ProgressionRecipe } from "@/theory";
import type { KeyPoolId } from "./key-pool";

/** Questions in one session at one level. */
export const SESSION_LENGTH = 10;

/** The kinds of exercise a level can run. */
export type ExerciseKind = "melody" | "harmony";

/** Stable identifiers for each skill, shaped like the future `skills` table. */
export type SkillId =
  | "melody-major"
  | "melody-minor"
  | "harmony-major"
  | "harmony-minor"
  | "melody-dorian"
  | "melody-mixolydian"
  | "melody-lydian"
  | "melody-phrygian";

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
 * A chords-and-progressions level: a progression recipe by roman numeral,
 * applied in each question's key. Single chords are progressions of length 1.
 */
export type HarmonyLevel = LevelBase &
  Readonly<{
    exercise: "harmony";
    /** Progression settings by roman numeral, applied in each question's key. */
    progression: ProgressionRecipe;
  }>;

/**
 * A level of a skill ladder, shaped like a row of the future `lessons` table.
 * The id is stored with every attempt, so it never changes once released; the
 * name is for display only and can be reworded freely.
 *
 * Changing a level's generator settings or key pool changes the questions its
 * seeds give, so it needs a new QUESTION_GENERATOR_VERSION (see question.ts).
 */
export type Level = MelodyLevel | HarmonyLevel;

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

type MelodyLadderStep = Readonly<{
  majorName: string;
  minorName: string;
  melody: MelodyRecipe;
}>;

/**
 * The 8-step melodic dictation ladder, easiest first. The degree set widens on
 * single notes, then phrases get longer, then leaps and notes below the tonic
 * arrive. Stepwise phrases come after all seven degrees, because stepping needs
 * neighbouring degrees, which 1, 3 and 5 alone do not have.
 *
 * Recipes use degree numbers, so the exact same 8 steps work in both major and
 * natural minor (melodySettings turns 3, 6 and 7 into b3, b6 and b7 in minor).
 */
const MELODY_LADDER: readonly MelodyLadderStep[] = [
  {
    majorName: "Home notes: 1, 3, 5",
    minorName: "Home notes: 1, ♭3, 5",
    melody: {
      length: 1,
      degrees: [1, 3, 5],
      range: TONIC_TO_OCTAVE,
      maxMove: NO_MOVES,
    },
  },
  {
    majorName: "First five",
    minorName: "First five",
    melody: {
      length: 1,
      degrees: [1, 2, 3, 4, 5],
      range: TONIC_TO_OCTAVE,
      maxMove: NO_MOVES,
    },
  },
  {
    majorName: "All seven",
    minorName: "All seven",
    melody: {
      length: 1,
      degrees: ALL,
      range: TONIC_TO_OCTAVE,
      maxMove: NO_MOVES,
    },
  },
  {
    majorName: "Two-note steps",
    minorName: "Two-note steps",
    melody: {
      length: 2,
      degrees: ALL,
      range: TONIC_TO_OCTAVE,
      maxMove: 1,
      startDegrees: [1, 3, 5],
    },
  },
  {
    majorName: "Three-note steps",
    minorName: "Three-note steps",
    melody: {
      length: 3,
      degrees: ALL,
      range: TONIC_TO_OCTAVE,
      maxMove: 1,
      startDegrees: [1, 3, 5],
    },
  },
  {
    majorName: "Four notes home",
    minorName: "Four notes home",
    melody: {
      length: 4,
      degrees: ALL,
      range: TONIC_TO_OCTAVE,
      maxMove: 1,
      endDegrees: [1],
    },
  },
  {
    majorName: "Five notes, small skips",
    minorName: "Five notes, small skips",
    melody: {
      length: 5,
      degrees: ALL,
      range: TONIC_TO_OCTAVE,
      maxMove: 2,
    },
  },
  {
    majorName: "Below the tonic",
    minorName: "Below the tonic",
    melody: {
      length: 5,
      degrees: ALL,
      range: { low: -3, high: 7 },
      maxMove: 4,
    },
  },
];

const MELODY_MAJOR_LEVELS: readonly MelodyLevel[] = MELODY_LADDER.map(
  (step, index) => ({
    id: `melody-major-${index + 1}`,
    skillId: "melody-major",
    exercise: "melody",
    mode: "major",
    keyPool: "major",
    name: step.majorName,
    sessionLength: SESSION_LENGTH,
    melody: step.melody,
  }),
);

const MELODY_MINOR_LEVELS: readonly MelodyLevel[] = MELODY_LADDER.map(
  (step, index) => ({
    id: `melody-minor-${index + 1}`,
    skillId: "melody-minor",
    exercise: "melody",
    mode: "minor",
    keyPool: "minor",
    name: step.minorName,
    sessionLength: SESSION_LENGTH,
    melody: step.melody,
  }),
);

/**
 * The major-key chords-and-progressions ladder, easiest first. Single chords
 * widen from I, IV, V up to all six non-diminished triads, then three- and
 * four-chord progressions start on I with no immediate repeats and no end rule.
 */
const HARMONY_MAJOR_LEVELS: readonly HarmonyLevel[] = [
  {
    id: "harmony-major-1",
    skillId: "harmony-major",
    exercise: "harmony",
    keyPool: "major",
    name: "Primary chords: I, IV, V",
    sessionLength: SESSION_LENGTH,
    progression: { length: 1, chords: ["I", "IV", "V"] },
  },
  {
    id: "harmony-major-2",
    skillId: "harmony-major",
    exercise: "harmony",
    keyPool: "major",
    name: "Adding vi",
    sessionLength: SESSION_LENGTH,
    progression: { length: 1, chords: ["I", "IV", "V", "vi"] },
  },
  {
    id: "harmony-major-3",
    skillId: "harmony-major",
    exercise: "harmony",
    keyPool: "major",
    name: "Adding ii",
    sessionLength: SESSION_LENGTH,
    progression: { length: 1, chords: ["I", "ii", "IV", "V", "vi"] },
  },
  {
    id: "harmony-major-4",
    skillId: "harmony-major",
    exercise: "harmony",
    keyPool: "major",
    name: "All six chords",
    sessionLength: SESSION_LENGTH,
    progression: { length: 1, chords: ["I", "ii", "iii", "IV", "V", "vi"] },
  },
  {
    id: "harmony-major-5",
    skillId: "harmony-major",
    exercise: "harmony",
    keyPool: "major",
    name: "Three-chord progressions",
    sessionLength: SESSION_LENGTH,
    progression: {
      length: 3,
      chords: ["I", "IV", "V"],
      startChords: ["I"],
    },
  },
  {
    id: "harmony-major-6",
    skillId: "harmony-major",
    exercise: "harmony",
    keyPool: "major",
    name: "Four chords: I, IV, V",
    sessionLength: SESSION_LENGTH,
    progression: {
      length: 4,
      chords: ["I", "IV", "V"],
      startChords: ["I"],
    },
  },
  {
    id: "harmony-major-7",
    skillId: "harmony-major",
    exercise: "harmony",
    keyPool: "major",
    name: "Four chords with vi",
    sessionLength: SESSION_LENGTH,
    progression: {
      length: 4,
      chords: ["I", "IV", "V", "vi"],
      startChords: ["I"],
    },
  },
  {
    id: "harmony-major-8",
    skillId: "harmony-major",
    exercise: "harmony",
    keyPool: "major",
    name: "Four chords with ii",
    sessionLength: SESSION_LENGTH,
    progression: {
      length: 4,
      chords: ["I", "ii", "IV", "V", "vi"],
      startChords: ["I"],
    },
  },
  {
    id: "harmony-major-9",
    skillId: "harmony-major",
    exercise: "harmony",
    keyPool: "major",
    name: "Four chords, all six",
    sessionLength: SESSION_LENGTH,
    progression: {
      length: 4,
      chords: ["I", "ii", "iii", "IV", "V", "vi"],
      startChords: ["I"],
    },
  },
];

/**
 * The minor-key chords-and-progressions ladder, easiest first. Uses the six
 * non-diminished functional triads (i, bIII, iv, V, bVI, bVII) with harmonic
 * minor's major V to match the i iv V i cadence.
 */
const HARMONY_MINOR_LEVELS: readonly HarmonyLevel[] = [
  {
    id: "harmony-minor-1",
    skillId: "harmony-minor",
    exercise: "harmony",
    keyPool: "minor",
    name: "Primary chords: i, iv, V",
    sessionLength: SESSION_LENGTH,
    progression: { length: 1, chords: ["i", "iv", "V"] },
  },
  {
    id: "harmony-minor-2",
    skillId: "harmony-minor",
    exercise: "harmony",
    keyPool: "minor",
    name: "Adding ♭VI",
    sessionLength: SESSION_LENGTH,
    progression: { length: 1, chords: ["i", "iv", "V", "bVI"] },
  },
  {
    id: "harmony-minor-3",
    skillId: "harmony-minor",
    exercise: "harmony",
    keyPool: "minor",
    name: "Adding ♭VII",
    sessionLength: SESSION_LENGTH,
    progression: { length: 1, chords: ["i", "iv", "V", "bVI", "bVII"] },
  },
  {
    id: "harmony-minor-4",
    skillId: "harmony-minor",
    exercise: "harmony",
    keyPool: "minor",
    name: "All six chords",
    sessionLength: SESSION_LENGTH,
    progression: {
      length: 1,
      chords: ["i", "bIII", "iv", "V", "bVI", "bVII"],
    },
  },
  {
    id: "harmony-minor-5",
    skillId: "harmony-minor",
    exercise: "harmony",
    keyPool: "minor",
    name: "Three-chord progressions",
    sessionLength: SESSION_LENGTH,
    progression: {
      length: 3,
      chords: ["i", "iv", "V"],
      startChords: ["i"],
    },
  },
  {
    id: "harmony-minor-6",
    skillId: "harmony-minor",
    exercise: "harmony",
    keyPool: "minor",
    name: "Four chords: i, iv, V",
    sessionLength: SESSION_LENGTH,
    progression: {
      length: 4,
      chords: ["i", "iv", "V"],
      startChords: ["i"],
    },
  },
  {
    id: "harmony-minor-7",
    skillId: "harmony-minor",
    exercise: "harmony",
    keyPool: "minor",
    name: "Four chords with ♭VI",
    sessionLength: SESSION_LENGTH,
    progression: {
      length: 4,
      chords: ["i", "iv", "V", "bVI"],
      startChords: ["i"],
    },
  },
  {
    id: "harmony-minor-8",
    skillId: "harmony-minor",
    exercise: "harmony",
    keyPool: "minor",
    name: "Four chords with ♭VII",
    sessionLength: SESSION_LENGTH,
    progression: {
      length: 4,
      chords: ["i", "iv", "V", "bVI", "bVII"],
      startChords: ["i"],
    },
  },
  {
    id: "harmony-minor-9",
    skillId: "harmony-minor",
    exercise: "harmony",
    keyPool: "minor",
    name: "Four chords, all six",
    sessionLength: SESSION_LENGTH,
    progression: {
      length: 4,
      chords: ["i", "bIII", "iv", "V", "bVI", "bVII"],
      startChords: ["i"],
    },
  },
];

type ModalMode = "dorian" | "mixolydian" | "lydian" | "phrygian";

type ModalLadderStep = Readonly<{
  name: string;
  melody: MelodyRecipe;
}>;

/**
 * The 3-step modal dictation ladder shared by dorian, mixolydian, lydian and
 * phrygian: single notes across all seven degrees, four-note stepwise phrases
 * ending on the tonic, and five-note phrases with skips up to a third.
 */
const MODAL_LADDER: readonly ModalLadderStep[] = [
  {
    name: "All seven",
    melody: {
      length: 1,
      degrees: ALL,
      range: TONIC_TO_OCTAVE,
      maxMove: NO_MOVES,
    },
  },
  {
    name: "Four notes home",
    melody: {
      length: 4,
      degrees: ALL,
      range: TONIC_TO_OCTAVE,
      maxMove: 1,
      endDegrees: [1],
    },
  },
  {
    name: "Five notes, small skips",
    melody: {
      length: 5,
      degrees: ALL,
      range: TONIC_TO_OCTAVE,
      maxMove: 2,
    },
  },
];

function modalLevels(mode: ModalMode): readonly MelodyLevel[] {
  const skillId: SkillId = `melody-${mode}`;
  return MODAL_LADDER.map((step, index) => ({
    id: `${skillId}-${index + 1}`,
    skillId,
    exercise: "melody",
    mode,
    keyPool: mode,
    name: step.name,
    sessionLength: SESSION_LENGTH,
    melody: step.melody,
  }));
}

/** Every skill and its levels, in the order `/practice` shows them. */
export const SKILLS: readonly Skill[] = [
  {
    id: "melody-major",
    name: "Melody: major",
    shortName: "Major melody",
    levels: MELODY_MAJOR_LEVELS,
  },
  {
    id: "melody-minor",
    name: "Melody: minor",
    shortName: "Minor melody",
    levels: MELODY_MINOR_LEVELS,
  },
  {
    id: "harmony-major",
    name: "Chords and progressions",
    shortName: "Chords",
    levels: HARMONY_MAJOR_LEVELS,
  },
  {
    id: "harmony-minor",
    name: "Chords: minor",
    shortName: "Minor chords",
    levels: HARMONY_MINOR_LEVELS,
  },
  {
    id: "melody-dorian",
    name: "Melody: dorian",
    shortName: "Dorian melody",
    levels: modalLevels("dorian"),
  },
  {
    id: "melody-mixolydian",
    name: "Melody: mixolydian",
    shortName: "Mixolydian melody",
    levels: modalLevels("mixolydian"),
  },
  {
    id: "melody-lydian",
    name: "Melody: lydian",
    shortName: "Lydian melody",
    levels: modalLevels("lydian"),
  },
  {
    id: "melody-phrygian",
    name: "Melody: phrygian",
    shortName: "Phrygian melody",
    levels: modalLevels("phrygian"),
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
