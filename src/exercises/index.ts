// The public API of the exercises module. Code outside src/exercises/ imports
// from here, never from the files behind it.

export {
  CADENCE_GAP_BEATS,
  DICTATION_BPM,
  degreeAnswers,
  dictationTimeline,
} from "./dictation";
export {
  type CurrentQuestion,
  reduceSession,
  type ReplaySound,
  type Session,
  type SessionEffect,
  type SessionEvent,
  type SessionPhase,
  type SessionStep,
  type Sound,
  startSession,
} from "./engine";
export {
  chordAnswers,
  HARMONY_BPM,
  harmonyAnswers,
  harmonyTimeline,
} from "./harmony";
export {
  KEY_POOLS,
  type KeyPoolId,
  MAJOR_KEY_POOL,
  MINOR_KEY_POOL,
} from "./key-pool";
export {
  type ExerciseKind,
  type HarmonyLevel,
  type Level,
  LEVELS,
  levelById,
  type MelodyLevel,
  SESSION_LENGTH,
  type Skill,
  type SkillId,
  SKILLS,
  UnknownLevelError,
} from "./levels";
export { type Mark, markAnswers, type QuestionResult } from "./marking";
export {
  type ExerciseQuestion,
  type HarmonyQuestion,
  makeQuestion,
  type MelodyQuestion,
  type Question,
  QUESTION_GENERATOR_VERSION,
  questionForLevel,
} from "./question";
export { questionSeeds } from "./session-seeds";
export {
  type Confusion,
  type SessionSummary,
  summarizeSession,
} from "./summary";
