import type { Pitch } from "./pitch";

/**
 * Pitches to sound together: from `start` beats into the timeline, for
 * `length` beats. Beats, not seconds, so the audio layer chooses the tempo.
 */
export type TimelineEvent = Readonly<{
  start: number;
  length: number;
  pitches: readonly Pitch[];
}>;

/** What the audio layer plays: events in any order, overlapping if they like. */
export type Timeline = readonly TimelineEvent[];

/** Beats from the start to the end of the last event to finish; 0 if empty. */
export function timelineLength(timeline: Timeline): number {
  return timeline.reduce(
    (end, event) => Math.max(end, event.start + event.length),
    0,
  );
}

/**
 * The second timeline played `gap` beats after the first one ends: a cadence,
 * then a pause, then the question.
 */
export function joinTimelines(
  first: Timeline,
  second: Timeline,
  gap: number,
): Timeline {
  // Written as !(gap >= 0) so that NaN is rejected too.
  if (!(gap >= 0)) {
    throw new RangeError(
      `The gap between timelines must be 0 or more beats, not ${gap}`,
    );
  }
  const offset = timelineLength(first) + gap;
  return [
    ...first,
    ...second.map((event) => ({ ...event, start: event.start + offset })),
  ];
}
