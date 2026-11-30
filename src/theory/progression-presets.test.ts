import { describe, expect, it } from "vitest";
import { parseKey } from "./key";
import { checkProgressionSettings } from "./progression";
import {
  PROGRESSION_PRESETS,
  progressionSettings,
} from "./progression-presets";
import { formatRomanNumeral } from "./roman-numeral";

describe("PROGRESSION_PRESETS", () => {
  it("can all be satisfied in every everyday major key", () => {
    for (const tonic of [
      "C",
      "G",
      "D",
      "A",
      "E",
      "B",
      "F#",
      "Db",
      "Ab",
      "Eb",
      "Bb",
      "F",
    ]) {
      for (const recipe of Object.values(PROGRESSION_PRESETS)) {
        expect(() =>
          checkProgressionSettings(
            progressionSettings(parseKey(`${tonic} major`), recipe),
          ),
        ).not.toThrow();
      }
    }
  });
});

describe("progressionSettings", () => {
  it("parses numeral strings into chords for the given key", () => {
    const settings = progressionSettings(parseKey("Eb major"), {
      length: 4,
      chords: ["I", "ii", "IV", "V", "vi"],
      startChords: ["I"],
      endChords: ["I", "V"],
      allowRepeats: true,
    });
    expect(settings.key).toEqual(parseKey("Eb major"));
    expect(settings.length).toBe(4);
    expect(settings.chords.map(formatRomanNumeral)).toEqual([
      "I",
      "ii",
      "IV",
      "V",
      "vi",
    ]);
    expect(settings.startChords?.map(formatRomanNumeral)).toEqual(["I"]);
    expect(settings.endChords?.map(formatRomanNumeral)).toEqual(["I", "V"]);
    expect(settings.allowRepeats).toBe(true);
  });

  it("leaves optional filters undefined when omitted", () => {
    const settings = progressionSettings(parseKey("C major"), {
      length: 1,
      chords: ["I", "IV", "V"],
    });
    expect(settings.startChords).toBeUndefined();
    expect(settings.endChords).toBeUndefined();
    expect(settings.allowRepeats).toBeUndefined();
  });

  it("throws a SyntaxError when a numeral cannot be parsed", () => {
    expect(() =>
      progressionSettings(parseKey("C major"), {
        length: 1,
        chords: ["I", "not-a-chord"],
      }),
    ).toThrow(SyntaxError);
  });
});
