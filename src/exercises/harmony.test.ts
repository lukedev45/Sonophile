import { describe, expect, it } from "vitest";
import {
  cadenceTimeline,
  formatPitch,
  parseRomanNumeral,
  progressionTimeline,
  type Timeline,
} from "@/theory";
import { CADENCE_GAP_BEATS } from "./dictation";
import { reduceSession, type SessionEvent, startSession } from "./engine";
import {
  chordAnswers,
  HARMONY_BPM,
  harmonyAnswers,
  harmonyTimeline,
} from "./harmony";
import { LEVELS, levelById } from "./levels";
import { type HarmonyQuestion, questionForLevel } from "./question";
import { questionSeeds } from "./session-seeds";

function describeTimeline(timeline: Timeline) {
  return timeline.map(
    (event) =>
      `${event.start}+${event.length}: ${event.pitches.map(formatPitch).join(" ")}`,
  );
}

function harmonyLevel(id: string) {
  const level = levelById(id);
  if (level.exercise !== "harmony") {
    throw new Error(`Expected ${id} to be a harmony level`);
  }
  return level;
}

describe("chordAnswers and harmonyAnswers", () => {
  it("returns each harmony level's chords as numerals in scale order", () => {
    expect(harmonyAnswers(harmonyLevel("harmony-major-1"))).toEqual([
      "I",
      "IV",
      "V",
    ]);
    expect(harmonyAnswers(harmonyLevel("harmony-major-2"))).toEqual([
      "I",
      "IV",
      "V",
      "vi",
    ]);
    expect(harmonyAnswers(harmonyLevel("harmony-major-3"))).toEqual([
      "I",
      "ii",
      "IV",
      "V",
      "vi",
    ]);
    expect(harmonyAnswers(harmonyLevel("harmony-major-4"))).toEqual([
      "I",
      "ii",
      "iii",
      "IV",
      "V",
      "vi",
    ]);
    expect(harmonyAnswers(harmonyLevel("harmony-minor-1"))).toEqual([
      "i",
      "iv",
      "V",
    ]);
    expect(harmonyAnswers(harmonyLevel("harmony-minor-2"))).toEqual([
      "i",
      "iv",
      "V",
      "bVI",
    ]);
    expect(harmonyAnswers(harmonyLevel("harmony-minor-3"))).toEqual([
      "i",
      "iv",
      "V",
      "bVI",
      "bVII",
    ]);
    expect(harmonyAnswers(harmonyLevel("harmony-minor-4"))).toEqual([
      "i",
      "bIII",
      "iv",
      "V",
      "bVI",
      "bVII",
    ]);
  });

  it("sorts chords into scale order, deduplicates them and breaks root ties consistently", () => {
    expect(chordAnswers(["V", "I", "IV", "I"])).toEqual(["I", "IV", "V"]);
    expect(chordAnswers(["III", "bIII", "iv", "IV"])).toEqual([
      "bIII",
      "III",
      "IV",
      "iv",
    ]);
  });
});

describe("harmony settings", () => {
  it("plays at 90 bpm with one beat of silence between cadence and progression", () => {
    expect(HARMONY_BPM).toBe(90);
    expect(CADENCE_GAP_BEATS).toBe(1);
  });
});

describe("harmonyTimeline", () => {
  const PROGRESSION: HarmonyQuestion = questionForLevel(
    harmonyLevel("harmony-major-6"),
    1,
  );

  it("plays the key's cadence", () => {
    expect(harmonyTimeline("cadence", PROGRESSION, [])).toEqual(
      cadenceTimeline(PROGRESSION.key),
    );
  });

  it("plays the progression at two beats per chord", () => {
    expect(harmonyTimeline("question", PROGRESSION, [])).toEqual(
      progressionTimeline(PROGRESSION.key, PROGRESSION.items),
    );
  });

  it("plays the cadence, one beat of silence, then two beats per chord", () => {
    const joined = harmonyTimeline("cadence-then-question", PROGRESSION, []);
    const cadence = cadenceTimeline(PROGRESSION.key);
    const progression = progressionTimeline(PROGRESSION.key, PROGRESSION.items);
    expect(joined.slice(0, cadence.length)).toEqual(cadence);
    // Cadence is 1 + 1 + 1 + 2 = 5 beats; after 1 beat's gap, progression starts at beat 6.
    expect(
      joined.slice(cadence.length).map((event) => [event.start, event.length]),
    ).toEqual([
      [6, 2],
      [8, 2],
      [10, 2],
      [12, 2],
    ]);
    expect(joined.slice(cadence.length).map((event) => event.pitches)).toEqual(
      progression.map((event) => event.pitches),
    );
  });

  it("voices given numerals the same way as a question for like-for-like contrast", () => {
    const given = ["I", "V", "IV", "I"];
    expect(
      describeTimeline(harmonyTimeline("given", PROGRESSION, given)),
    ).toEqual(
      describeTimeline(
        progressionTimeline(PROGRESSION.key, given.map(parseRomanNumeral)),
      ),
    );
  });

  it("needs one given answer per chord to play them", () => {
    expect(() => harmonyTimeline("given", PROGRESSION, ["I", "IV"])).toThrow(
      new RangeError("4 chords need 4 given answers, not 2"),
    );
  });

  it("plays a minor-key progression after the i iv V i cadence and one beat of silence", () => {
    const minorProgression: HarmonyQuestion = questionForLevel(
      harmonyLevel("harmony-minor-6"),
      1,
    );
    const joined = harmonyTimeline(
      "cadence-then-question",
      minorProgression,
      [],
    );
    const cadence = cadenceTimeline(minorProgression.key);
    const progression = progressionTimeline(
      minorProgression.key,
      minorProgression.items,
    );
    expect(joined.slice(0, cadence.length)).toEqual(cadence);
    expect(
      joined.slice(cadence.length).map((event) => [event.start, event.length]),
    ).toEqual([
      [6, 2],
      [8, 2],
      [10, 2],
      [12, 2],
    ]);
    expect(joined.slice(cadence.length).map((event) => event.pitches)).toEqual(
      progression.map((event) => event.pitches),
    );
  });
});

describe("a harmony session through the unchanged engine", () => {
  it("accepts every harmony level's questions in startSession and finishes a session", () => {
    for (const level of LEVELS) {
      if (level.exercise !== "harmony") continue;
      const questions = questionSeeds(1, level.sessionLength).map((seed) =>
        questionForLevel(level, seed),
      );
      const vocabulary = harmonyAnswers(level);
      let session = startSession(questions, vocabulary);
      const send = (event: SessionEvent<string>) => {
        session = reduceSession(session, event).session;
      };
      send({ type: "start" });
      send({ type: "loaded" });
      for (const question of questions) {
        send({ type: "playbackEnded", playbackId: session.playbackId, at: 0 });
        for (const answer of question.answers) {
          send({ type: "enter", answer, at: 1000 });
        }
        send({ type: "next" });
      }
      expect(session.phase).toEqual({
        name: "summary",
        summary: {
          questions: level.sessionLength,
          fullyCorrect: level.sessionLength,
          itemsCorrect: level.sessionLength * level.progression.length,
          itemsTotal: level.sessionLength * level.progression.length,
          percentCorrect: 100,
          confusions: [],
        },
      });
    }
  });
});
