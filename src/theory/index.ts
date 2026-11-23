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
  scaleTimeline,
} from "./timeline-builders";
export { type UpperVoices, type Voicing, voiceChords } from "./voicing";
