import { type Chord, chordTones } from "./chord";
import { elementAt } from "./element-at";
import { formatKey, type Key } from "./key";
import { createRandom } from "./random";
import { formatRomanNumeral } from "./roman-numeral";

/**
 * Bump this whenever the same seed and settings could give a different
 * progression: any change to the rules, the order of random draws or the
 * random generator itself. Golden tests lock version 1's exact output.
 */
export const PROGRESSION_GENERATOR_VERSION = 1;

export const PROGRESSION_LIMITS = {
  /** Progression lengths, in chords. */
  shortest: 1,
  longest: 8,
} as const;

export type ProgressionSettings = Readonly<{
  key: Key;
  /** Chords in the progression, 1 to 8. */
  length: number;
  /** The chords the progression may use. Each must be spellable in `key`. */
  chords: readonly Chord[];
  /** Chords the progression may start on. Leave out for any allowed chord. */
  startChords?: readonly Chord[];
  /** Chords the progression may end on. Leave out for any allowed chord. */
  endChords?: readonly Chord[];
  /** Whether a chord may repeat back to back. Default no. */
  allowRepeats?: boolean;
}>;

export type Progression = Readonly<{
  key: Key;
  version: number;
  chords: readonly Chord[];
}>;

export type ProgressionSettingsProblem =
  | "invalid-setting"
  | "chord-not-spellable"
  | "start-chord-not-allowed"
  | "end-chord-not-allowed"
  | "no-valid-move"
  | "no-complete-progression";

/**
 * Settings that no progression can satisfy, found before anything is
 * generated. `problem` says which check failed, for code; the message says
 * why, for people.
 */
export class ProgressionSettingsError extends Error {
  readonly problem: ProgressionSettingsProblem;

  constructor(problem: ProgressionSettingsProblem, message: string) {
    super(message);
    this.name = "ProgressionSettingsError";
    this.problem = problem;
  }
}

function sameChord(a: Chord, b: Chord): boolean {
  return (
    a.root.number === b.root.number &&
    a.root.alteration === b.root.alteration &&
    a.quality === b.quality
  );
}

function fail(problem: ProgressionSettingsProblem, message: string): never {
  throw new ProgressionSettingsError(problem, message);
}

function isWholeNumberFrom(value: number, low: number, high: number): boolean {
  return Number.isInteger(value) && value >= low && value <= high;
}

// Keep each distinct chord once, in first-seen order, so duplicate entries in
// settings cannot skew draw probabilities.
function distinctChords(chords: readonly Chord[]): Chord[] {
  const unique: Chord[] = [];
  for (const chord of chords) {
    if (!unique.some((seen) => sameChord(seen, chord))) {
      unique.push(chord);
    }
  }
  return unique;
}

function checkSubset(
  chosen: readonly Chord[] | undefined,
  allowed: readonly Chord[],
  what: "start" | "end",
): void {
  if (chosen === undefined) return;
  if (chosen.length === 0) {
    fail(
      "invalid-setting",
      `No ${what} chords are given; leave them out to allow any allowed chord`,
    );
  }
  for (const chord of chosen) {
    if (!allowed.some((candidate) => sameChord(candidate, chord))) {
      fail(
        `${what}-chord-not-allowed`,
        `The ${what} chord ${formatRomanNumeral(chord)} is not one of the allowed chords`,
      );
    }
  }
}

type Plan = Readonly<{
  chords: readonly Chord[];
  indices: readonly number[];
  starts: readonly number[];
  allowRepeats: boolean;
  finishable: readonly ReadonlySet<number>[];
}>;

function plan(settings: ProgressionSettings): Plan {
  const { shortest, longest } = PROGRESSION_LIMITS;
  const { key, length } = settings;
  const allowRepeats = settings.allowRepeats ?? false;

  if (!isWholeNumberFrom(length, shortest, longest)) {
    fail(
      "invalid-setting",
      `The length must be a whole number of chords from ${shortest} to ${longest}, not ${length}`,
    );
  }
  if (settings.chords.length === 0) {
    fail("invalid-setting", "At least one chord must be allowed");
  }

  const chords = distinctChords(settings.chords);
  for (const chord of chords) {
    try {
      chordTones(key, chord);
    } catch {
      fail(
        "chord-not-spellable",
        `${formatRomanNumeral(chord)} cannot be spelled in ${formatKey(key)}`,
      );
    }
  }

  checkSubset(settings.startChords, chords, "start");
  checkSubset(settings.endChords, chords, "end");

  if (length > 1 && !allowRepeats && chords.length < 2) {
    fail(
      "no-valid-move",
      "Repeats are not allowed, and at least two different chords are needed for a progression of more than one chord",
    );
  }

  const isIn = (chord: Chord, list: readonly Chord[] | undefined): boolean =>
    list === undefined || list.some((candidate) => sameChord(candidate, chord));

  const indices = chords.map((_, index) => index);

  // Work backwards from the last chord: which chord indices at each slot can
  // still lead to an allowed ending?
  const finishable: Set<number>[] = [];
  const last = new Set<number>();
  for (const index of indices) {
    if (isIn(elementAt(chords, index), settings.endChords)) {
      last.add(index);
    }
  }
  finishable[length - 1] = last;

  for (let slot = length - 2; slot >= 0; slot -= 1) {
    const after = elementAt(finishable, slot + 1);
    const here = new Set<number>();
    for (const from of indices) {
      const onward = indices.some(
        (to) => (allowRepeats || to !== from) && after.has(to),
      );
      if (onward) here.add(from);
    }
    finishable[slot] = here;
  }

  const first = elementAt(finishable, 0);
  const starts = indices.filter(
    (index) =>
      isIn(elementAt(chords, index), settings.startChords) && first.has(index),
  );
  if (starts.length === 0) {
    fail(
      "no-complete-progression",
      `No ${length}-chord progression in ${formatKey(key)} fits these settings: every way of starting on an allowed chord runs out of valid moves before reaching an end chord`,
    );
  }

  return { chords, indices, starts, allowRepeats, finishable };
}

/**
 * Throws a ProgressionSettingsError if no progression can satisfy the
 * settings, and otherwise does nothing. generateProgression runs the same
 * check itself before drawing anything.
 */
export function checkProgressionSettings(settings: ProgressionSettings): void {
  plan(settings);
}

/**
 * A chord progression from a seed. The same seed and settings always give the
 * same progression, in every browser and in Node, so a server can regenerate a
 * question to check its answer.
 *
 * Generation never retries: it works backwards from the last slot to find
 * which chords can still lead to a valid ending, then takes one even draw per
 * chord among those options. Throws a ProgressionSettingsError before any draw
 * if the settings cannot be satisfied, and a RangeError for an invalid seed.
 */
export function generateProgression(
  settings: ProgressionSettings,
  seed: number,
): Progression {
  const random = createRandom(seed);
  const { chords, indices, starts, allowRepeats, finishable } = plan(settings);

  let current = random.pick(starts);
  const picked = [elementAt(chords, current)];
  for (let slot = 1; slot < settings.length; slot += 1) {
    const previous = current;
    const onward = elementAt(finishable, slot);
    const options = indices.filter(
      (candidate) =>
        (allowRepeats || candidate !== previous) && onward.has(candidate),
    );
    current = random.pick(options);
    picked.push(elementAt(chords, current));
  }

  return {
    key: settings.key,
    version: PROGRESSION_GENERATOR_VERSION,
    chords: picked,
  };
}
