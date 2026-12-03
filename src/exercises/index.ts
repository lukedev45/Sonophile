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
  questionVocabulary,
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
  DORIAN_KEY_POOL,
  KEY_POOLS,
  type KeyPoolId,
  LYDIAN_KEY_POOL,
  MAJOR_KEY_POOL,
  MINOR_KEY_POOL,
  MIXOLYDIAN_KEY_POOL,
  PHRYGIAN_KEY_POOL,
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
export {
  type RecheckAccepted,
  recheckAnswers,
  type RecheckInput,
  type RecheckRejected,
  type RecheckRejectionReason,
  type RecheckResult,
} from "./recheck";
export { questionSeeds } from "./session-seeds";
export {
  type Confusion,
  type SessionSummary,
  summarizeSession,
} from "./summary";
