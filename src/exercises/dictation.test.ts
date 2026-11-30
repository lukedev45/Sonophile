import { describe, expect, it } from "vitest";
import {
  cadenceTimeline,
  elementAt,
  formatPitch,
  parseKey,
  type Timeline,
} from "@/theory";
import {
  CADENCE_GAP_BEATS,
  DICTATION_BPM,
  degreeAnswers,
  dictationTimeline,
} from "./dictation";
import { reduceSession, type SessionEvent, startSession } from "./engine";
import { levelById } from "./levels";
import { questionForLevel } from "./question";
import { questionSeeds } from "./session-seeds";

function melodyLevel(id: string) {
  const level = levelById(id);
  if (level.exercise !== "melody") {
    throw new Error(`Expected ${id} to be a melody level`);
  }
  return level;
}

function describeTimeline(timeline: Timeline) {
  return timeline.map(
    (event) =>
      `${event.start}+${event.length}: ${event.pitches.map(formatPitch).join(" ")}`,
  );
}

// "G major: 6:E3 5:D3 1:G3 7:F#3 6:E3" (see question-goldens.test.ts).
const BELOW_THE_TONIC = questionForLevel(melodyLevel("melody-major-8"), 0);

describe("degreeAnswers", () => {
  it("is 1 to 7 in major", () => {
    expect(degreeAnswers("major")).toEqual(["1", "2", "3", "4", "5", "6", "7"]);
  });

  it("names each mode's degrees relative to major, ready for Phase 3", () => {
    expect(degreeAnswers("minor")).toEqual([
      "1",
      "2",
      "b3",
      "4",
      "5",
      "b6",
      "b7",
    ]);
  });
});

describe("dictation settings", () => {
  it("play at 90 bpm with one beat of silence between cadence and phrase", () => {
    expect(DICTATION_BPM).toBe(90);
    expect(CADENCE_GAP_BEATS).toBe(1);
  });
});

describe("dictationTimeline", () => {
  it("plays the key's cadence", () => {
    expect(dictationTimeline("cadence", BELOW_THE_TONIC, [])).toEqual(
      cadenceTimeline(BELOW_THE_TONIC.key),
    );
  });

  it("plays the phrase one beat per note", () => {
    expect(
      describeTimeline(dictationTimeline("question", BELOW_THE_TONIC, [])),
    ).toEqual(["0+1: E3", "1+1: D3", "2+1: G3", "3+1: F#3", "4+1: E3"]);
  });

  it("plays the cadence, a beat of silence, then the phrase", () => {
    const joined = dictationTimeline(
      "cadence-then-question",
      BELOW_THE_TONIC,
      [],
    );
    const cadence = cadenceTimeline(BELOW_THE_TONIC.key);
    expect(joined.slice(0, cadence.length)).toEqual(cadence);
    // I, IV and V take a beat each and the last I two, so the cadence ends at
    // beat 5 and the phrase starts after one beat of silence, at beat 6.
    expect(describeTimeline(joined.slice(cadence.length))).toEqual([
      "6+1: E3",
      "7+1: D3",
      "8+1: G3",
      "9+1: F#3",
      "10+1: E3",
    ]);
  });

  it("plays each given degree in the octave nearest the note it answered", () => {
    // Asked 6:E3 5:D3 1:G3 7:F#3 6:E3. Answering 5 6 7 1 2 plays D3 (not D4)
    // by E3, E3 by D3, F#3 (not F#4) by G3, G3 by F#3, and A3 (three steps up,
    // not four down) by E3.
    expect(
      describeTimeline(
        dictationTimeline("given", BELOW_THE_TONIC, ["5", "6", "7", "1", "2"]),
      ),
    ).toEqual(["0+1: D3", "1+1: E3", "2+1: F#3", "3+1: G3", "4+1: A3"]);
  });

  it("keeps alterations when playing a given answer", () => {
    // Asked 6:E3(-2) 5:D3(-3) 1:G3(0) 7:F#3(-1) 6:E3(-2) in G major.
    // Answering b7 near E3 plays F3 (not F#3), b3 near G3 plays Bb3, #4 near
    // F#3(-1) plays C#3 (position -4, three steps down), and b6 plays Eb3.
    expect(
      describeTimeline(
        dictationTimeline("given", BELOW_THE_TONIC, [
          "b7",
          "5",
          "b3",
          "#4",
          "b6",
        ]),
      ),
    ).toEqual(["0+1: F3", "1+1: D3", "2+1: Bb3", "3+1: C#3", "4+1: Eb3"]);

    // In A minor (tonic A3), answering raised 7 plays G#3 rather than natural G3.
    const minorQuestion = {
      ...BELOW_THE_TONIC,
      key: parseKey("A minor"),
      items: BELOW_THE_TONIC.items.slice(0, 1).map((note) => ({
        ...note,
        position: 0,
      })),
      answers: ["1"],
    };
    expect(
      describeTimeline(dictationTimeline("given", minorQuestion, ["7"])),
    ).toEqual(["0+1: G#3"]);
  });

  it("plays each given minor degree in the octave nearest the asked note", () => {
    // In G# minor (tonic G#3 = pos 0):
    // asked pos 4 (5 = D#4): answering b3 (pos 2) plays B3; b7 (pos 6) plays F#4.
    // asked pos -2 (b6 = E3): answering b7 (pos -1) plays F#3; 1 (pos 0) plays G#3.
    const base = elementAt(BELOW_THE_TONIC.items, 0);
    const gSharpMinor = {
      ...BELOW_THE_TONIC,
      levelId: "melody-minor-8",
      key: parseKey("G# minor"),
      items: [
        { ...base, position: 4 },
        { ...base, position: 4 },
        { ...base, position: -2 },
        { ...base, position: -2 },
      ],
      answers: ["5", "5", "b6", "b6"],
    };
    expect(
      describeTimeline(
        dictationTimeline("given", gSharpMinor, ["b3", "b7", "b7", "1"]),
      ),
    ).toEqual(["0+1: B3", "1+1: F#4", "2+1: F#3", "3+1: G#3"]);
  });

  it("needs one given answer per note to play them", () => {
    expect(() =>
      dictationTimeline("given", BELOW_THE_TONIC, ["5", "6"]),
    ).toThrow(new RangeError("5 notes need 5 given answers, not 2"));
  });
});

describe("a dictation session", () => {
  it("runs through the engine with real questions, all answered correctly", () => {
    const level = melodyLevel("melody-major-6");
    const questions = questionSeeds(1, 10).map((seed) =>
      questionForLevel(level, seed),
    );
    let session = startSession(questions, degreeAnswers("major"));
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
        questions: 10,
        fullyCorrect: 10,
        itemsCorrect: 40,
        itemsTotal: 40,
        percentCorrect: 100,
        confusions: [],
      },
    });
  });

  it("runs a minor-key session through the engine with altered degrees", () => {
    const level = melodyLevel("melody-minor-6");
    const questions = questionSeeds(1, 10).map((seed) =>
      questionForLevel(level, seed),
    );
    let session = startSession(questions, degreeAnswers("minor"));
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
        questions: 10,
        fullyCorrect: 10,
        itemsCorrect: 40,
        itemsTotal: 40,
        percentCorrect: 100,
        confusions: [],
      },
    });
  });

  it.each(["dorian", "mixolydian", "lydian", "phrygian"] as const)(
    "builds vamp timelines and runs a full %s session through the engine",
    (mode) => {
      const level = melodyLevel(`melody-${mode}-2`);
      const questions = questionSeeds(1, 10).map((seed) =>
        questionForLevel(level, seed),
      );
      const vocabulary = degreeAnswers(mode);
      let session = startSession(questions, vocabulary);
      const send = (event: SessionEvent<string>) => {
        session = reduceSession(session, event).session;
      };
      send({ type: "start" });
      send({ type: "loaded" });
      for (const question of questions) {
        expect(
          dictationTimeline("cadence-then-question", question, []).length,
        ).toBe(3 + question.items.length);
        expect(dictationTimeline("given", question, question.answers)).toEqual(
          dictationTimeline("question", question, []),
        );
        send({ type: "playbackEnded", playbackId: session.playbackId, at: 0 });
        for (const answer of question.answers) {
          send({ type: "enter", answer, at: 1000 });
        }
        send({ type: "next" });
      }
      expect(session.phase).toEqual({
        name: "summary",
        summary: {
          questions: 10,
          fullyCorrect: 10,
          itemsCorrect: 40,
          itemsTotal: 40,
          percentCorrect: 100,
          confusions: [],
        },
      });
    },
  );
});
