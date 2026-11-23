import { midiNumber, type Timeline, timelineLength } from "@/theory";

/** One note to play, in seconds from the start of playback. */
export type ScheduledNote = Readonly<{
  midi: number;
  startSeconds: number;
  durationSeconds: number;
}>;

/**
 * The share of its slot a note sounds for before it is released. Releasing a
 * little early leaves a gap, so the same note played twice in a row is heard
 * as two notes rather than one long one.
 */
export const NOTE_LENGTH_FRACTION = 0.9;

/** Seconds per beat at a tempo in beats per minute. */
export function secondsPerBeat(bpm: number): number {
  if (!Number.isFinite(bpm) || bpm <= 0) {
    throw new RangeError(
      `A tempo must be a positive number of beats per minute, not ${bpm}`,
    );
  }
  return 60 / bpm;
}

/**
 * Turns a timeline in beats into notes in seconds at a tempo, ordered by start
 * time. Pure, so it is tested without any audio.
 */
export function scheduleTimeline(
  timeline: Timeline,
  bpm: number,
): readonly ScheduledNote[] {
  const beat = secondsPerBeat(bpm);
  return timeline
    .flatMap((event) =>
      event.pitches.map((pitch) => ({
        midi: midiNumber(pitch),
        startSeconds: event.start * beat,
        durationSeconds: event.length * beat * NOTE_LENGTH_FRACTION,
      })),
    )
    .sort((a, b) => a.startSeconds - b.startSeconds);
}

/** How long the timeline lasts at a tempo, to the end of its last slot. */
export function timelineSeconds(timeline: Timeline, bpm: number): number {
  return timelineLength(timeline) * secondsPerBeat(bpm);
}
