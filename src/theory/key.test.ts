import { describe, expect, it } from "vitest";
import { ALL_PITCH_CLASSES } from "./arbitraries.testutil";
import { formatKey, parseKey } from "./key";
import { MODE_NAMES } from "./mode";

describe("parseKey", () => {
  it("reads mode names that contain a space", () => {
    expect(parseKey("G# harmonic minor")).toEqual({
      tonic: { letter: "G", accidental: 1 },
      mode: "harmonic minor",
    });
  });

  it("rejects a key without a mode", () => {
    expect(() => parseKey("C")).toThrow(SyntaxError);
    expect(() => parseKey("C")).toThrow(
      'Invalid key "C": expected a tonic and a mode separated by a space, as in "F# major"',
    );
  });

  it("rejects a bad tonic, naming it", () => {
    expect(() => parseKey("H major")).toThrow(
      'Invalid pitch class "H": expected a capital letter A to G at the start, not "H"',
    );
  });

  it("rejects a bad mode, naming it", () => {
    expect(() => parseKey("C Major")).toThrow('Invalid mode "Major"');
    expect(() => parseKey("C  major")).toThrow('Invalid mode " major"');
  });
});

describe("parseKey and formatKey", () => {
  it("round-trip all 315 keys", () => {
    for (const tonic of ALL_PITCH_CLASSES) {
      for (const mode of MODE_NAMES) {
        const key = { tonic, mode };
        expect(parseKey(formatKey(key))).toEqual(key);
      }
    }
  });

  it("write the tonic, a space and the mode", () => {
    expect(
      formatKey({ tonic: { letter: "F", accidental: 1 }, mode: "major" }),
    ).toBe("F# major");
  });
});
