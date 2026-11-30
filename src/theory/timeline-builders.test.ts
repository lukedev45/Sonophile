import { describe, expect, it } from "vitest";
import { parseKey } from "./key";
import { generateMelody } from "./melody";
import { MELODY_PRESETS, melodySettings } from "./melody-presets";
import { formatPitch, parsePitch } from "./pitch";
import { parseRomanNumeral } from "./roman-numeral";
import { joinTimelines, type Timeline, timelineLength } from "./timeline";
import {
  cadenceTimeline,
  chordTimeline,
  melodyTimeline,
  notesTimeline,
  progressionTimeline,
  scaleTimeline,
} from "./timeline-builders";
import { voiceChords } from "./voicing";

function describeTimeline(timeline: Timeline) {
  return timeline.map((event) => ({
    start: event.start,
    length: event.length,
    pitches: event.pitches.map(formatPitch).join(" "),
  }));
}

describe("cadenceTimeline", () => {
  it("plays one beat per chord and two for the last, bass first", () => {
    expect(describeTimeline(cadenceTimeline(parseKey("C major")))).toEqual([
      { start: 0, length: 1, pitches: "C3 C4 E4 G4" },
      { start: 1, length: 1, pitches: "F2 C4 F4 A4" },
      { start: 2, length: 1, pitches: "G2 B3 D4 G4" },
      { start: 3, length: 2, pitches: "C3 C4 E4 G4" },
    ]);
    expect(timelineLength(cadenceTimeline(parseKey("C major")))).toBe(5);
  });

  it.each([
    [
      "D dorian",
      [
        { start: 0, length: 1, pitches: "D3 D4 F4 A4" },
        { start: 1, length: 1, pitches: "G2 D4 G4 B4" },
        { start: 2, length: 2, pitches: "D3 D4 F4 A4" },
      ],
    ],
    [
      "G mixolydian",
      [
        { start: 0, length: 1, pitches: "G2 G3 B3 D4" },
        { start: 1, length: 1, pitches: "F2 F3 A3 C4" },
        { start: 2, length: 2, pitches: "G2 G3 B3 D4" },
      ],
    ],
    [
      "F lydian",
      [
        { start: 0, length: 1, pitches: "F2 F4 A4 C5" },
        { start: 1, length: 1, pitches: "G2 D4 G4 B4" },
        { start: 2, length: 2, pitches: "F2 C4 F4 A4" },
      ],
    ],
    [
      "E phrygian",
      [
        { start: 0, length: 1, pitches: "E2 E4 G4 B4" },
        { start: 1, length: 1, pitches: "F2 F4 A4 C5" },
        { start: 2, length: 2, pitches: "E2 E4 G4 B4" },
      ],
    ],
  ])("plays the %s vamp with two beats on the final tonic", (key, expected) => {
    const timeline = cadenceTimeline(parseKey(key));
    expect(describeTimeline(timeline)).toEqual(expected);
    expect(timelineLength(timeline)).toBe(4);
  });

  it.each(["B locrian", "A harmonic minor", "A melodic minor"])(
    "throws for %s, which has no default cadence",
    (key) => {
      const parsed = parseKey(key);
      expect(() => cadenceTimeline(parsed)).toThrow(
        `No default cadence for ${parsed.mode}`,
      );
    },
  );
});

describe("chordTimeline", () => {
  it("holds one chord for two beats, voiced like a first chord", () => {
    expect(
      describeTimeline(
        chordTimeline(parseKey("C major"), parseRomanNumeral("V")),
      ),
    ).toEqual([{ start: 0, length: 2, pitches: "G2 G3 B3 D4" }]);
  });

  it("plays borrowed chords too", () => {
    expect(
      describeTimeline(
        chordTimeline(parseKey("C major"), parseRomanNumeral("bVII")),
      ),
    ).toEqual([{ start: 0, length: 2, pitches: "Bb2 Bb3 D4 F4" }]);
  });
});

describe("progressionTimeline", () => {
  it("gives the same events as chordTimeline for a single chord", () => {
    const cases = [
      ["C major", "V"],
      ["Eb major", "IV"],
      ["G# minor", "V"],
      ["C major", "bVII"],
    ] as const;
    for (const [keyText, numeral] of cases) {
      const key = parseKey(keyText);
      const chord = parseRomanNumeral(numeral);
      expect(progressionTimeline(key, [chord])).toEqual(
        chordTimeline(key, chord),
      );
    }
  });

  it("plays each chord for two beats, voiced with voiceChords", () => {
    const key = parseKey("C major");
    const chords = ["I", "IV", "V", "vi"].map(parseRomanNumeral);
    const timeline = progressionTimeline(key, chords);
    const voicings = voiceChords(key, chords);

    expect(timelineLength(timeline)).toBe(8);
    expect(timeline.map((event) => [event.start, event.length])).toEqual([
      [0, 2],
      [2, 2],
      [4, 2],
      [6, 2],
    ]);
    expect(timeline.map((event) => event.pitches)).toEqual(
      voicings.map((voicing) => [voicing.bass, ...voicing.upper]),
    );
  });

  it("is empty for no chords", () => {
    expect(progressionTimeline(parseKey("C major"), [])).toEqual([]);
  });
});

describe("scaleTimeline", () => {
  it.each([
    ["C major", "C4 D4 E4 F4 G4 A4 B4 C5"],
    ["G major", "G3 A3 B3 C4 D4 E4 F#4 G4"],
    // The octave number changes at C, not at the tonic.
    ["B major", "B3 C#4 D#4 E4 F#4 G#4 A#4 B4"],
    ["Cb major", "Cb4 Db4 Eb4 Fb4 Gb4 Ab4 Bb4 Cb5"],
    ["Gb major", "Gb4 Ab4 Bb4 Cb5 Db5 Eb5 F5 Gb5"],
    ["A minor", "A3 B3 C4 D4 E4 F4 G4 A4"],
    ["G# harmonic minor", "G#3 A#3 B3 C#4 D#4 E4 F##4 G#4"],
    ["D dorian", "D4 E4 F4 G4 A4 B4 C5 D5"],
  ])("%s is %s, one beat per note", (key, expected) => {
    const timeline = scaleTimeline(parseKey(key));
    expect(
      timeline
        .map((event) => event.pitches.map(formatPitch).join(" "))
        .join(" "),
    ).toBe(expected);
    expect(timeline.map((event) => event.start)).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7,
    ]);
    expect(timeline.every((event) => event.length === 1)).toBe(true);
  });
});

describe("a cadence then a scale", () => {
  it("joins with the scale starting after the gap", () => {
    const key = parseKey("A minor");
    const joined = joinTimelines(cadenceTimeline(key), scaleTimeline(key), 1);
    expect(joined[4]?.start).toBe(6);
    expect(timelineLength(joined)).toBe(14);
  });
});

describe("melodyTimeline", () => {
  it("plays a generated phrase one beat per note", () => {
    const melody = generateMelody(
      melodySettings(parseKey("B major"), MELODY_PRESETS.C),
      5,
    );
    expect(describeTimeline(melodyTimeline(melody))).toEqual(
      ["F#4", "G#4", "A#4", "F#4", "E4", "B3"].map((pitches, start) => ({
        start,
        length: 1,
        pitches,
      })),
    );
  });
});

describe("notesTimeline", () => {
  it("plays single notes one beat each, in order", () => {
    const pitches = ["D3", "E3", "F#3"].map(parsePitch);
    expect(describeTimeline(notesTimeline(pitches))).toEqual([
      { start: 0, length: 1, pitches: "D3" },
      { start: 1, length: 1, pitches: "E3" },
      { start: 2, length: 1, pitches: "F#3" },
    ]);
  });

  it("is empty for no notes", () => {
    expect(notesTimeline([])).toEqual([]);
  });
});
