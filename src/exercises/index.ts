// The public API of the exercises module. Code outside src/exercises/ imports
// from here, never from the files behind it.

export { MAJOR_KEY_POOL } from "./key-pool";
export {
  type Level,
  LEVELS,
  levelById,
  SESSION_LENGTH,
  UnknownLevelError,
} from "./levels";
export {
  makeQuestion,
  type MelodyQuestion,
  type Question,
  QUESTION_GENERATOR_VERSION,
} from "./question";
export { questionSeeds } from "./session-seeds";
