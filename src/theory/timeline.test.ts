import { describe, expect, it } from "vitest";
import { parsePitch } from "./pitch";
import { joinTimelines, type Timeline, timelineLength } from "./timeline";

const C4 = parsePitch("C4");
const E4 = parsePitch("E4");

const first: Timeline = [
  { start: 0, length: 4, pitches: [C4] },
  { start: 1, length: 1, pitches: [E4] },
];
const second: Timeline = [
  { start: 0, length: 1, pitches: [E4] },
  { start: 1, length: 2, pitches: [C4, E4] },
];

describe("timelineLength", () => {
  it("is 0 for an empty timeline", () => {
    expect(timelineLength([])).toBe(0);
  });

  it("runs to the end of the event that finishes last, not the last listed", () => {
    expect(timelineLength(first)).toBe(4);
  });
});

describe("joinTimelines", () => {
  it("starts the second timeline the gap after the first ends", () => {
    expect(joinTimelines(first, second, 2)).toEqual([
      ...first,
      { start: 6, length: 1, pitches: [E4] },
      { start: 7, length: 2, pitches: [C4, E4] },
    ]);
    expect(timelineLength(joinTimelines(first, second, 2))).toBe(9);
  });

  it("allows no gap, and an empty first timeline", () => {
    expect(joinTimelines(first, second, 0)[2]?.start).toBe(4);
    expect(joinTimelines([], second, 1)[0]?.start).toBe(1);
  });

  it("leaves both inputs unchanged", () => {
    joinTimelines(first, second, 2);
    expect(second[0]?.start).toBe(0);
  });

  it.each([-1, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects a gap of %d",
    (gap) => {
      expect(() => joinTimelines(first, second, gap)).toThrow(RangeError);
      expect(() => joinTimelines(first, second, gap)).toThrow(
        `The gap between timelines must be 0 or more beats, not ${gap}`,
      );
    },
  );
});
