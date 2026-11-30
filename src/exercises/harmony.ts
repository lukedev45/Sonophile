import {
  cadenceTimeline,
  type Chord,
  CHORD_QUALITIES,
  formatRomanNumeral,
  joinTimelines,
  parseRomanNumeral,
  progressionTimeline,
  type Timeline,
} from "@/theory";
import { CADENCE_GAP_BEATS } from "./dictation";
import type { Sound } from "./engine";
import type { HarmonyLevel } from "./levels";
import type { Question } from "./question";

// Harmony (chords and progressions): hear a cadence and one or more chords,
// answer each chord by its roman numeral. This file is what dictation.ts is
// to melody: the answer vocabulary, tempo and timelines behind each sound.

/** The tempo of every harmony sound, at every level (2 beats per chord). */
export const HARMONY_BPM = 90;

function compareChords(a: Chord, b: Chord): number {
  return (
    a.root.number - b.root.number ||
    a.root.alteration - b.root.alteration ||
    CHORD_QUALITIES.indexOf(a.quality) - CHORD_QUALITIES.indexOf(b.quality)
  );
}

/**
 * The answer vocabulary for a set of roman numerals: canonical numerals in
 * scale order (I, ii, iii, IV, V, vi), deduplicated.
 */
export function chordAnswers(chords: readonly string[]): string[] {
  const unique = new Map<string, Chord>();
  for (const numeral of chords) {
    const parsed = parseRomanNumeral(numeral);
    unique.set(formatRomanNumeral(parsed), parsed);
  }
  return [...unique.values()].sort(compareChords).map(formatRomanNumeral);
}

/** A harmony level's answer vocabulary, in scale order. */
export function harmonyAnswers(level: HarmonyLevel): string[] {
  return chordAnswers(level.progression.chords);
}

/**
 * The notes behind a sound the engine asks for. `given` is the numerals
 * answered, voiced with `progressionTimeline` the same way as the question so
 * "Play my answer" contrasts like for like.
 */
export function harmonyTimeline(
  sound: Sound,
  question: Question<Chord, string>,
  given: readonly string[],
): Timeline {
  const progression = () => progressionTimeline(question.key, question.items);
  switch (sound) {
    case "cadence":
      return cadenceTimeline(question.key);
    case "question":
      return progression();
    case "cadence-then-question":
      return joinTimelines(
        cadenceTimeline(question.key),
        progression(),
        CADENCE_GAP_BEATS,
      );
    case "given": {
      if (given.length !== question.items.length) {
        throw new RangeError(
          `${question.items.length} chords need ${question.items.length} given answers, not ${given.length}`,
        );
      }
      return progressionTimeline(question.key, given.map(parseRomanNumeral));
    }
  }
}
