import { formatPitch, type Timeline } from "@/theory";

/**
 * The spelled note names of each event in a timeline, lowest first: a cadence
 * gives one line per chord ("C3 C4 E4 G4"), a scale one line per note.
 */
export function describeTimeline(timeline: Timeline): string[] {
  return [...timeline]
    .sort((a, b) => a.start - b.start)
    .map((event) => event.pitches.map(formatPitch).join(" "));
}
