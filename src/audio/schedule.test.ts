import { describe, expect, it } from "vitest";
import { cadenceTimeline, parseKey, parsePitch, type Timeline } from "@/theory";
import {
  NOTE_LENGTH_FRACTION,
  scheduleTimeline,
  secondsPerBeat,
  timelineSeconds,
} from "./schedule";

describe("secondsPerBeat", () => {
  it("is 60 / bpm", () => {
    expect(secondsPerBeat(60)).toBe(1);
    expect(secondsPerBeat(120)).toBe(0.5);
  });

  it.each([0, -60, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects a tempo of %d",
    (bpm) => {
      expect(() => secondsPerBeat(bpm)).toThrow(RangeError);
    },
  );
});

describe("scheduleTimeline", () => {
  it("times the C major cadence at 120 bpm, releasing each chord at 90% of its slot", () => {
    const notes = scheduleTimeline(cadenceTimeline(parseKey("C major")), 120);
    // Four notes per chord (bass and three upper voices).
    expect(notes).toHaveLength(16);
    expect([...new Set(notes.map((note) => note.startSeconds))]).toEqual([
      0, 0.5, 1, 1.5,
    ]);
    const first = notes.filter((note) => note.startSeconds === 0);
    expect(first.map((note) => note.midi)).toEqual([48, 60, 64, 67]);
    expect(first.every((note) => note.durationSeconds === 0.45)).toBe(true);
    // The last chord is two beats long.
    const last = notes.filter((note) => note.startSeconds === 1.5);
    expect(last.every((note) => note.durationSeconds === 0.9)).toBe(true);
  });

  it("leaves a gap between repeated notes so they stay distinct", () => {
    const c4 = parsePitch("C4");
    const timeline: Timeline = [
      { start: 0, length: 1, pitches: [c4] },
      { start: 1, length: 1, pitches: [c4] },
    ];
    const [first, second] = scheduleTimeline(timeline, 140);
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    if (first === undefined || second === undefined) return;
    expect(first.startSeconds + first.durationSeconds).toBeLessThan(
      second.startSeconds,
    );
    expect(first.durationSeconds / secondsPerBeat(140)).toBeCloseTo(
      NOTE_LENGTH_FRACTION,
    );
  });

  it("orders notes by start time whatever the timeline's order", () => {
    const timeline: Timeline = [
      { start: 2, length: 1, pitches: [parsePitch("E4")] },
      { start: 0, length: 1, pitches: [parsePitch("C4")] },
    ];
    expect(scheduleTimeline(timeline, 60).map((note) => note.midi)).toEqual([
      60, 64,
    ]);
  });

  it("gives nothing for an empty timeline", () => {
    expect(scheduleTimeline([], 90)).toEqual([]);
  });
});

describe("timelineSeconds", () => {
  it("runs to the end of the last slot", () => {
    // The cadence is 5 beats: 1 + 1 + 1 + 2.
    expect(timelineSeconds(cadenceTimeline(parseKey("A minor")), 60)).toBe(5);
    expect(timelineSeconds([], 60)).toBe(0);
  });
});
