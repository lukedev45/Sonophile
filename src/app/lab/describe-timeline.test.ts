import { describe, expect, it } from "vitest";
import { cadenceTimeline, parseKey, scaleTimeline } from "@/theory";
import { describeTimeline } from "./describe-timeline";

describe("describeTimeline", () => {
  it("gives one line per chord of a cadence, keeping the spelling", () => {
    expect(describeTimeline(cadenceTimeline(parseKey("A minor")))).toEqual([
      "A2 A3 C4 E4",
      "D3 A3 D4 F4",
      "E2 G#3 B3 E4",
      "A2 A3 C4 E4",
    ]);
  });

  it("gives one line per note of a scale", () => {
    expect(describeTimeline(scaleTimeline(parseKey("B major")))).toEqual([
      "B3",
      "C#4",
      "D#4",
      "E4",
      "F#4",
      "G#4",
      "A#4",
      "B4",
    ]);
  });

  it("orders events by start time", () => {
    const [first, second] = scaleTimeline(parseKey("C major"));
    if (first === undefined || second === undefined) throw new Error("empty");
    expect(describeTimeline([second, first])).toEqual(["C4", "D4"]);
  });
});
