import { describe, expect, it } from "vitest";
import { DICTATION_BPM, HARMONY_BPM } from "@/exercises";
import { tasterQuestion, tasterTimeline } from "./home-taster.logic";

describe("tasterQuestion", () => {
  it("is deterministic and always picks an expected answer inside the mode vocabulary", () => {
    for (let seed = 1; seed <= 30; seed += 1) {
      const melody = tasterQuestion("melody", seed);
      expect(melody).toEqual(tasterQuestion("melody", seed));
      expect(melody.vocabulary).toEqual(["1", "3", "5"]);
      expect(melody.vocabulary).toContain(melody.expected);
      expect(melody.question.exercise).toBe("melody");
      expect(melody.replayNoun).toBe("note");

      const harmony = tasterQuestion("harmony", seed);
      expect(harmony).toEqual(tasterQuestion("harmony", seed));
      expect(harmony.vocabulary).toEqual(["I", "IV", "V"]);
      expect(harmony.vocabulary).toContain(harmony.expected);
      expect(harmony.question.exercise).toBe("harmony");
      expect(harmony.replayNoun).toBe("chord");
    }
  });
});

describe("tasterTimeline", () => {
  it("builds melody and harmony timelines for all sounds with the exercise BPM", () => {
    const melody = tasterQuestion("melody", 7);
    expect(tasterTimeline(melody.question, "cadence-then-question").bpm).toBe(
      DICTATION_BPM,
    );
    expect(
      tasterTimeline(melody.question, "cadence").timeline.length,
    ).toBeGreaterThan(0);
    expect(tasterTimeline(melody.question, "question").timeline).toHaveLength(
      1,
    );
    expect(
      tasterTimeline(melody.question, "given", ["1"]).timeline,
    ).toHaveLength(1);

    const harmony = tasterQuestion("harmony", 7);
    expect(tasterTimeline(harmony.question, "cadence-then-question").bpm).toBe(
      HARMONY_BPM,
    );
    expect(
      tasterTimeline(harmony.question, "cadence").timeline.length,
    ).toBeGreaterThan(0);
    expect(tasterTimeline(harmony.question, "question").timeline).toHaveLength(
      1,
    );
    expect(
      tasterTimeline(harmony.question, "given", ["IV"]).timeline,
    ).toHaveLength(1);
  });
});
