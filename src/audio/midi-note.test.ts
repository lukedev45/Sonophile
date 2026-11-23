import { describe, expect, it } from "vitest";
import { midiNumber, parsePitch } from "@/theory";
import { midiToToneNote } from "./midi-note";

describe("midiToToneNote", () => {
  it.each([
    [0, "C-1"],
    [21, "A0"],
    [59, "B3"],
    [60, "C4"],
    [61, "C#4"],
    [69, "A4"],
    [108, "C8"],
    [127, "G9"],
  ])("gives MIDI %i as %s", (midi, expected) => {
    expect(midiToToneNote(midi)).toBe(expected);
  });

  it("names the sound, not the spelling: B#3 and C4 are both C4", () => {
    expect(midiToToneNote(midiNumber(parsePitch("B#3")))).toBe("C4");
    expect(midiToToneNote(midiNumber(parsePitch("Cb4")))).toBe("B3");
  });

  it.each([-1, 128, 60.5, Number.NaN])("rejects %d", (midi) => {
    expect(() => midiToToneNote(midi)).toThrow(RangeError);
  });

  it("gives names that Tone.js reads back as the same MIDI number, for all 128", async () => {
    // Tone.js's note parser needs no audio context, so the real library checks
    // the conversion. A bare number would be read as hertz instead.
    const { Frequency } = await import("tone");
    for (let midi = 0; midi <= 127; midi += 1) {
      expect(Frequency(midiToToneNote(midi)).toMidi()).toBe(midi);
    }
    expect(Frequency(69).toFrequency()).toBe(69);
  });
});
