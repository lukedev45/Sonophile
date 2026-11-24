import {
  cadenceTimeline,
  elementAt,
  formatScaleDegree,
  joinTimelines,
  type ModeName,
  modeDegrees,
  nearestPosition,
  notesTimeline,
  parseScaleDegree,
  pitchAtPosition,
  type Timeline,
} from "@/theory";
import type { Sound } from "./engine";
import type { MelodyQuestion } from "./question";

// Melodic dictation: hear a cadence and a phrase, answer each note by its
// degree. This file is what the engine leaves to the exercise type: the
// answers it accepts and the notes behind each sound it asks for.

/** The tempo of every sound, at every level. */
export const DICTATION_BPM = 90;

/** Silence between the cadence and the phrase. */
export const CADENCE_GAP_BEATS = 1;

/**
 * The answer vocabulary for a mode: its degrees, named relative to major. In
 * major these are "1" to "7", the same text makeQuestion uses for the
 * expected answers.
 */
export function degreeAnswers(mode: ModeName): string[] {
  return modeDegrees(mode).map(formatScaleDegree);
}

/**
 * The notes behind a sound the engine asks for. `given` is the answers
 * entered, used only for "given" ("Play my answer"): each answer plays in the
 * key, in the octave nearest the note it answered, so a 5 given for a note
 * just above the tonic plays below it rather than leaping up a fifth.
 */
export function dictationTimeline(
  sound: Sound,
  question: MelodyQuestion,
  given: readonly string[],
): Timeline {
  const phrase = () => notesTimeline(question.items.map((note) => note.pitch));
  switch (sound) {
    case "cadence":
      return cadenceTimeline(question.key);
    case "question":
      return phrase();
    case "cadence-then-question":
      return joinTimelines(
        cadenceTimeline(question.key),
        phrase(),
        CADENCE_GAP_BEATS,
      );
    case "given": {
      if (given.length !== question.items.length) {
        throw new RangeError(
          `${question.items.length} notes need ${question.items.length} given answers, not ${given.length}`,
        );
      }
      return notesTimeline(
        question.items.map((note, index) => {
          const { number } = parseScaleDegree(elementAt(given, index));
          return pitchAtPosition(
            question.key,
            nearestPosition(note.position, number),
          );
        }),
      );
    }
  }
}
