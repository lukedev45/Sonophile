import { elementAt } from "./element-at";
import { mod } from "./integer";
import { describeInterval, intervalBetween, transposePitch } from "./interval";
import { formatKey, type Key } from "./key";
import { modeDegrees } from "./mode";
import type { Pitch } from "./pitch";
import { createRandom } from "./random";
import { pitchInOctaveFrom, TONIC_LOWEST } from "./register";
import {
  degreeInterval,
  formatScaleDegree,
  type ScaleDegree,
} from "./scale-degree";

/**
 * Bump this whenever the same seed and settings could give a different phrase:
 * any change to the rules, the weights, the order of random draws or the
 * random generator itself. Golden tests lock version 1's exact output.
 */
export const MELODY_GENERATOR_VERSION = 1;

export const MELODY_LIMITS = {
  /** Phrase lengths, in notes. */
  shortest: 1,
  longest: 8,
  /**
   * Scale positions: 0 is the tonic, 7 the tonic an octave up, -7 an octave
   * down. These keep phrases within the piano's sampled range.
   */
  lowestPosition: -7,
  highestPosition: 14,
  /** The largest move allowed, in scale steps: up to an octave. */
  largestMove: 7,
} as const;

export type MelodySettings = Readonly<{
  key: Key;
  /** Notes in the phrase, 1 to 8. */
  length: number;
  /** The degrees the phrase may use. Each must be one of the key's mode. */
  degrees: readonly ScaleDegree[];
  /** Lowest and highest scale position, both included. */
  range: Readonly<{ low: number; high: number }>;
  /** The largest move between notes, in scale steps: 1 is steps only. */
  maxMove: number;
  /** Degrees the phrase may start on. Leave out for any allowed degree. */
  startDegrees?: readonly ScaleDegree[];
  /** Degrees the phrase may end on. Leave out for any allowed degree. */
  endDegrees?: readonly ScaleDegree[];
  /** Whether a note may be followed by the same note. Default no. */
  allowRepeats?: boolean;
}>;

export type MelodyNote = Readonly<{
  /** Scale position: 0 is the tonic, 1 the next scale note up. */
  position: number;
  /** The degree answers are checked against, ignoring octave. */
  degree: ScaleDegree;
  pitch: Pitch;
}>;

export type Melody = Readonly<{
  key: Key;
  version: number;
  notes: readonly MelodyNote[];
}>;

export type MelodySettingsProblem =
  | "invalid-setting"
  | "degree-not-in-key"
  | "start-degree-not-allowed"
  | "end-degree-not-allowed"
  | "no-allowed-note-in-range"
  | "no-valid-move"
  | "no-complete-phrase";

/**
 * Settings that no phrase can satisfy, found before anything is generated.
 * `problem` says which check failed, for code; the message says why, for
 * people.
 */
export class MelodySettingsError extends Error {
  readonly problem: MelodySettingsProblem;

  constructor(problem: MelodySettingsProblem, message: string) {
    super(message);
    this.name = "MelodySettingsError";
    this.problem = problem;
  }
}

// Soft preference for small moves, as integer weights indexed by the size of
// the move in scale steps: a repeat (when allowed), a step, a third, a fourth,
// then anything larger.
const MOVE_WEIGHTS: readonly number[] = [2, 16, 4, 2];
const LARGER_MOVE_WEIGHT = 1;

// After a leap, stepping back the other way is the most natural resolution,
// so it gets extra weight. Required would be too strong: a set such as 1, 3
// and 5 has no step to go back by.
const STEP_BACK_BONUS = 4;

// Moves of this many scale steps or more (a fourth or larger) are leaps.
const LEAP = 3;

// Melodic intervals that sound tonal. Augmented and diminished ones (4 up to 7
// in major is an augmented fourth) are never generated.
const TONAL_QUALITIES: readonly string[] = ["P", "M", "m"];

// Whether the previous move was a leap still waiting to be answered: its
// direction (1 up, -1 down), or 0 if not.
type Leap = -1 | 0 | 1;

function sameDegree(a: ScaleDegree, b: ScaleDegree): boolean {
  return a.number === b.number && a.alteration === b.alteration;
}

function leapOf(move: number): Leap {
  if (move >= LEAP) return 1;
  if (move <= 0 - LEAP) return -1;
  return 0;
}

function fail(problem: MelodySettingsProblem, message: string): never {
  throw new MelodySettingsError(problem, message);
}

function isWholeNumberFrom(value: number, low: number, high: number): boolean {
  return Number.isInteger(value) && value >= low && value <= high;
}

function checkNumbers(settings: MelodySettings): void {
  const { shortest, longest, lowestPosition, highestPosition, largestMove } =
    MELODY_LIMITS;
  const { length, range, maxMove } = settings;
  if (!isWholeNumberFrom(length, shortest, longest)) {
    fail(
      "invalid-setting",
      `The length must be a whole number of notes from ${shortest} to ${longest}, not ${length}`,
    );
  }
  if (
    !isWholeNumberFrom(range.low, lowestPosition, highestPosition) ||
    !isWholeNumberFrom(range.high, range.low, highestPosition)
  ) {
    fail(
      "invalid-setting",
      `The range must be whole scale positions from ${lowestPosition} to ${highestPosition}, lowest first, not ${range.low} to ${range.high}`,
    );
  }
  if (!isWholeNumberFrom(maxMove, 1, largestMove)) {
    fail(
      "invalid-setting",
      `The largest move must be a whole number of scale steps from 1 to ${largestMove}, not ${maxMove}`,
    );
  }
}

// Each of `chosen` must be one of `allowed`; `what` names the list for errors.
function checkSubset(
  chosen: readonly ScaleDegree[] | undefined,
  allowed: readonly ScaleDegree[],
  what: "start" | "end",
): void {
  if (chosen === undefined) return;
  if (chosen.length === 0) {
    fail(
      "invalid-setting",
      `No ${what} degrees are given; leave them out to allow any allowed degree`,
    );
  }
  for (const degree of chosen) {
    if (!allowed.some((candidate) => sameDegree(candidate, degree))) {
      fail(
        `${what}-degree-not-allowed`,
        `The ${what} degree ${formatScaleDegree(degree)} is not one of the allowed degrees`,
      );
    }
  }
}

/** Everything about the settings that generation needs, worked out once. */
type Plan = Readonly<{
  /** Allowed positions within the range, lowest first. */
  positions: readonly number[];
  degreeAt: (position: number) => ScaleDegree;
  pitchAt: (position: number) => Pitch;
  /** Positions the first note may take that can still lead to a whole phrase. */
  starts: readonly number[];
  /** Whether a move from `from` (after `leap`) to `to` obeys the rules. */
  canMove: (from: number, leap: Leap, to: number) => boolean;
  /**
   * For each note index, the states (position and pending leap) from which
   * the rest of the phrase can still be completed.
   */
  finishable: readonly ReadonlySet<string>[];
}>;

function stateKey(position: number, leap: Leap): string {
  return `${position}/${leap}`;
}

function plan(settings: MelodySettings): Plan {
  checkNumbers(settings);
  const { key, length, range, maxMove } = settings;
  const allowRepeats = settings.allowRepeats ?? false;
  const mode = modeDegrees(key.mode);

  if (settings.degrees.length === 0) {
    fail("invalid-setting", "At least one degree must be allowed");
  }
  for (const degree of settings.degrees) {
    if (!mode.some((candidate) => sameDegree(candidate, degree))) {
      const own = elementAt(mode, degree.number - 1);
      fail(
        "degree-not-in-key",
        `${formatScaleDegree(degree)} is not in ${formatKey(key)}; its degree ${degree.number} is ${formatScaleDegree(own)}`,
      );
    }
  }
  checkSubset(settings.startDegrees, settings.degrees, "start");
  checkSubset(settings.endDegrees, settings.degrees, "end");

  const degreeAt = (position: number): ScaleDegree =>
    elementAt(mode, mod(position, 7));
  const isIn = (
    degree: ScaleDegree,
    list: readonly ScaleDegree[] | undefined,
  ): boolean =>
    list === undefined ||
    list.some((candidate) => sameDegree(candidate, degree));

  const positions: number[] = [];
  for (let position = range.low; position <= range.high; position += 1) {
    if (isIn(degreeAt(position), settings.degrees)) positions.push(position);
  }
  if (positions.length === 0) {
    fail(
      "no-allowed-note-in-range",
      `No allowed degree falls between scale positions ${range.low} and ${range.high}`,
    );
  }

  // Every pitch is the tonic transposed by the theory module, so spelling and
  // octave numbers are right: in B major, the 2nd above B3 is C#4.
  const tonic = pitchInOctaveFrom(key.tonic, TONIC_LOWEST);
  const pitches = positions.map((position) => {
    const degree = degreeInterval(degreeAt(position));
    const octaves = (position - mod(position, 7)) / 7;
    return transposePitch(tonic, {
      steps: degree.steps + octaves * 7,
      semitones: degree.semitones + octaves * 12,
    });
  });
  const pitchAt = (position: number): Pitch =>
    elementAt(pitches, positions.indexOf(position));

  // Whether the melodic interval between two notes is tonal, worked out once
  // per pair: the backwards pass below asks about the same pairs many times.
  const tonal = new Map<string, boolean>();
  const isTonal = (from: number, to: number): boolean => {
    const pair = `${from}/${to}`;
    const known = tonal.get(pair);
    if (known !== undefined) return known;
    const { quality } = describeInterval(
      intervalBetween(pitchAt(from), pitchAt(to)),
    );
    const result = TONAL_QUALITIES.includes(quality);
    tonal.set(pair, result);
    return result;
  };

  const canMove = (from: number, leap: Leap, to: number): boolean => {
    const move = to - from;
    // A repeat is a move of nothing, so it never answers a leap.
    if (move === 0) return allowRepeats && leap === 0;
    if (Math.abs(move) > maxMove) return false;
    // After a leap, the next move goes back the other way.
    if (leap !== 0 && Math.sign(move) === leap) return false;
    return isTonal(from, to);
  };

  if (
    length > 1 &&
    !positions.some((from) => positions.some((to) => canMove(from, 0, to)))
  ) {
    fail(
      "no-valid-move",
      // With repeats allowed this cannot happen: any note may follow itself.
      `Repeats are not allowed, and no two different allowed notes in the range are within ${maxMove} scale ${maxMove === 1 ? "step" : "steps"} of each other and a tonal (not augmented or diminished) interval apart`,
    );
  }

  // Work backwards from the last note: which states can still finish?
  const finishable: Set<string>[] = [];
  const last = new Set<string>();
  for (const position of positions) {
    if (isIn(degreeAt(position), settings.endDegrees)) {
      for (const leap of [-1, 0, 1] as const)
        last.add(stateKey(position, leap));
    }
  }
  finishable[length - 1] = last;
  for (let index = length - 2; index >= 0; index -= 1) {
    const after = elementAt(finishable, index + 1);
    const here = new Set<string>();
    for (const from of positions) {
      for (const leap of [-1, 0, 1] as const) {
        const onward = positions.some(
          (to) =>
            canMove(from, leap, to) &&
            after.has(stateKey(to, leapOf(to - from))),
        );
        if (onward) here.add(stateKey(from, leap));
      }
    }
    finishable[index] = here;
  }

  const first = elementAt(finishable, 0);
  const starts = positions.filter(
    (position) =>
      isIn(degreeAt(position), settings.startDegrees) &&
      first.has(stateKey(position, 0)),
  );
  if (starts.length === 0) {
    fail(
      "no-complete-phrase",
      `No ${length}-note phrase in ${formatKey(key)} fits these settings: every way of starting on an allowed note runs out of valid moves before reaching an end degree`,
    );
  }

  return { positions, degreeAt, pitchAt, starts, canMove, finishable };
}

/**
 * Throws a MelodySettingsError if no phrase can satisfy the settings, and
 * otherwise does nothing. generateMelody does the same check itself.
 */
export function checkMelodySettings(settings: MelodySettings): void {
  plan(settings);
}

function moveWeight(move: number, leap: Leap): number {
  const size = Math.abs(move);
  const weight =
    size < MOVE_WEIGHTS.length
      ? elementAt(MOVE_WEIGHTS, size)
      : LARGER_MOVE_WEIGHT;
  // canMove only allows going back after a leap, so a step here is a step back.
  return leap !== 0 && size === 1 ? weight * STEP_BACK_BONUS : weight;
}

/**
 * A short tonal phrase from a seed. The same seed and settings always give the
 * same phrase, in every browser and in Node, so a server can regenerate a
 * question to check its answer.
 *
 * Every phrase obeys these rules: it has the requested length; every degree is
 * allowed; every note is in the range; no move is larger than the maximum; no
 * note repeats immediately unless repeats are allowed; start and end degrees
 * are respected; no melodic interval is augmented or diminished; and after a
 * leap larger than a third, the next move goes back the other way. Smaller
 * moves are more likely.
 *
 * Generation never retries: it first works out which notes can still lead to
 * a valid ending, and only ever chooses among those, taking exactly one random
 * draw per note. Throws a MelodySettingsError, before any draw, if the
 * settings cannot be satisfied, and a RangeError for an invalid seed.
 */
export function generateMelody(settings: MelodySettings, seed: number): Melody {
  const random = createRandom(seed);
  const { positions, degreeAt, pitchAt, starts, canMove, finishable } =
    plan(settings);

  const note = (position: number): MelodyNote => ({
    position,
    degree: degreeAt(position),
    pitch: pitchAt(position),
  });

  let position = random.pick(starts);
  let leap: Leap = 0;
  const notes = [note(position)];
  for (let index = 1; index < settings.length; index += 1) {
    const from = position;
    const pending = leap;
    const onward = elementAt(finishable, index);
    const options = positions.filter(
      (to) =>
        canMove(from, pending, to) &&
        onward.has(stateKey(to, leapOf(to - from))),
    );
    position = random.weightedPick(
      options,
      options.map((to) => moveWeight(to - from, pending)),
    );
    leap = leapOf(position - from);
    notes.push(note(position));
  }

  return { key: settings.key, version: MELODY_GENERATOR_VERSION, notes };
}
