// The public API of the music theory module. Code outside src/theory/ imports
// from here, never from the files behind it.

export {
  type Accidental,
  ACCIDENTALS,
  formatAccidental,
  isAccidental,
  parseAccidental,
} from "./accidental";
export { defaultCadence, hasDefaultCadence } from "./cadence";
export {
  type Chord,
  CHORD_QUALITIES,
  type ChordQuality,
  type ChordTones,
  chordTones,
  diatonicTriad,
  diatonicTriads,
} from "./chord";
export { degreeOfPitchClass, pitchClassOfDegree } from "./degree-in-key";
// Not music theory, but src/exercises/ may import only @/theory and needs it.
export { elementAt } from "./element-at";
export {
  describeInterval,
  formatInterval,
  type Interval,
  intervalBetween,
  type IntervalDescription,
  type IntervalQuality,
  invertInterval,
  makeInterval,
  negateInterval,
  parseInterval,
  transposePitch,
  transposePitchClass,
} from "./interval";
export { formatKey, type Key, parseKey } from "./key";
export {
  checkMelodySettings,
  generateMelody,
  type Melody,
  MELODY_GENERATOR_VERSION,
  MELODY_LIMITS,
  type MelodyNote,
  type MelodySettings,
  MelodySettingsError,
  type MelodySettingsProblem,
} from "./melody";
export {
  checkMelodyGoldens,
  describeMelody,
  MELODY_GOLDENS,
  type MelodyGolden,
  type MelodyGoldenResult,
} from "./melody-goldens";
export {
  MELODY_PRESETS,
  type MelodyPresetName,
  type MelodyRecipe,
  melodySettings,
} from "./melody-presets";
export { formatLetter, type Letter, LETTERS, parseLetter } from "./letter";
export {
  formatMode,
  MODE_NAMES,
  modeDegrees,
  type ModeName,
  parseMode,
} from "./mode";
export {
  formatPitch,
  midiNumber,
  parsePitch,
  type Pitch,
  pitchClassOf,
  pitchesEnharmonic,
  pitchesEqual,
} from "./pitch";
export {
  chroma,
  formatPitchClass,
  parsePitchClass,
  type PitchClass,
  pitchClassesEnharmonic,
  pitchClassesEqual,
} from "./pitch-class";
export {
  degreeAtPosition,
  nearestPosition,
  pitchAtPosition,
  pitchOfDegreeNear,
} from "./position";
export {
  checkProgressionSettings,
  generateProgression,
  type Progression,
  PROGRESSION_GENERATOR_VERSION,
  PROGRESSION_LIMITS,
  type ProgressionSettings,
  ProgressionSettingsError,
  type ProgressionSettingsProblem,
} from "./progression";
export {
  checkProgressionGoldens,
  describeProgression,
  PROGRESSION_GOLDENS,
  type ProgressionGolden,
  type ProgressionGoldenResult,
} from "./progression-goldens";
export {
  PROGRESSION_PRESETS,
  type ProgressionPresetName,
  type ProgressionRecipe,
  progressionSettings,
} from "./progression-presets";
export { createRandom, MAX_SEED, type Random } from "./random";
export { formatRomanNumeral, parseRomanNumeral } from "./roman-numeral";
export { scaleOfKey } from "./scale";
export {
  type DegreeNumber,
  degreeInterval,
  formatScaleDegree,
  parseScaleDegree,
  type ScaleDegree,
} from "./scale-degree";
export {
  joinTimelines,
  type Timeline,
  type TimelineEvent,
  timelineLength,
} from "./timeline";
export {
  cadenceTimeline,
  chordTimeline,
  melodyTimeline,
  notesTimeline,
  progressionTimeline,
  scaleTimeline,
} from "./timeline-builders";
export { type UpperVoices, type Voicing, voiceChords } from "./voicing";
