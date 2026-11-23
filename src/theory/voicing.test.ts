import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  ALL_PITCH_CLASSES,
  KEY_SIGNATURE_KEYS,
  PROPERTY_RUNS,
  unlessUnspellable,
} from "./arbitraries.testutil";
import { defaultCadence } from "./cadence";
import { elementAt } from "./element-at";
import { type Chord, chordTones, diatonicTriads } from "./chord";
import { mod } from "./integer";
import { formatInterval, intervalBetween } from "./interval";
import { type Key, parseKey } from "./key";
import { letterIndex } from "./letter";
import { MODE_NAMES } from "./mode";
import { formatPitch, midiNumber, type Pitch, pitchClassOf } from "./pitch";
import {
  formatPitchClass,
  type PitchClass,
  pitchClassesEqual,
} from "./pitch-class";
import { pitchInOctaveFrom } from "./register";
import { parseRomanNumeral } from "./roman-numeral";
import { scaleOfKey } from "./scale";
import { type UpperVoices, type Voicing, voiceChords } from "./voicing";

const midi = midiNumber;

function voiced(key: string, numerals: string[]) {
  const voicings = voiceChords(parseKey(key), numerals.map(parseRomanNumeral));
  return {
    bass: voicings.map((voicing) => formatPitch(voicing.bass)).join(" "),
    upper: voicings.map((voicing) => voicing.upper.map(formatPitch).join(" ")),
  };
}

describe("voiceChords: the brief's cadences, exactly", () => {
  it("C major", () => {
    expect(voiced("C major", ["I", "IV", "V", "I"])).toEqual({
      bass: "C3 F2 G2 C3",
      upper: ["C4 E4 G4", "C4 F4 A4", "B3 D4 G4", "C4 E4 G4"],
    });
  });

  it("A minor", () => {
    expect(voiced("A minor", ["i", "iv", "V", "i"])).toEqual({
      bass: "A2 D3 E2 A2",
      upper: ["A3 C4 E4", "A3 D4 F4", "G#3 B3 E4", "A3 C4 E4"],
    });
  });

  it("breaks a tie in total movement with the lower top note", () => {
    // From C4 F4 A4, both B3 D4 G4 and D4 G4 B4 move 6 semitones in total.
    // The rule takes B3 D4 G4, whose top note (G4) is lower.
    const upper = voiced("C major", ["I", "IV", "V"]).upper;
    expect(upper[1]).toBe("C4 F4 A4");
    expect(upper[2]).toBe("B3 D4 G4");
  });
});

describe("voiceChords: the first chord", () => {
  it("is in root position with its root between G3 and F#4", () => {
    expect(voiced("F# major", ["I"]).upper[0]).toBe("F#4 A#4 C#5");
    expect(voiced("Gb major", ["I"]).upper[0]).toBe("Gb4 Bb4 Db5");
    expect(voiced("G major", ["I"]).upper[0]).toBe("G3 B3 D4");
  });

  it("returns nothing for no chords", () => {
    expect(voiceChords(parseKey("C major"), [])).toEqual([]);
  });
});

// The four qualities' intervals above the root, written out independently of
// chord.ts.
const EXPECTED_INTERVALS: Record<Chord["quality"], [string, string]> = {
  major: ["M3", "P5"],
  minor: ["m3", "P5"],
  diminished: ["m3", "d5"],
  augmented: ["M3", "A5"],
};

function sameSpellings(a: readonly PitchClass[], b: readonly PitchClass[]) {
  const names = (list: readonly PitchClass[]) =>
    list.map(formatPitchClass).sort().join(" ");
  return names(a) === names(b);
}

// Every way a voicing can break the brief's rules, as readable messages. The
// tests assert the list is empty once per case rather than calling expect()
// for each rule: thousands of separate expect() calls made the random
// progression property too slow for CI, and the messages say which rule broke.
function voicingProblems(key: Key, chord: Chord, voicing: Voicing): string[] {
  const tones = chordTones(key, chord);
  const [low, mid, high] = voicing.upper;
  const [bottom, middle, top] = [midi(low), midi(mid), midi(high)];
  const bass = midi(voicing.bass);
  const name = `${voicing.upper.map(formatPitch).join(" ")} over ${formatPitch(voicing.bass)}`;
  const rules: [boolean, string][] = [
    [
      pitchClassesEqual(pitchClassOf(voicing.bass), tones[0]),
      "bass is not the root",
    ],
    [
      sameSpellings(voicing.upper.map(pitchClassOf), tones),
      "upper voices are not the chord tones",
    ],
    [bass >= 40 && bass <= 51, "bass is outside E2..D#3"],
    [bottom >= 52 && top <= 79, "upper voices are outside E3..G5"],
    [
      bottom < middle && middle < top,
      "upper voices are not in ascending order",
    ],
    [top - bottom < 12, "upper voices span an octave or more"],
    [bass < bottom, "bass is not below the upper voices"],
  ];
  return rules
    .filter(([ok]) => !ok)
    .map(([, problem]) => `${name}: ${problem}`);
}

describe("voiceChords: the default cadence in all 15 major and 15 minor key signatures", () => {
  for (const name of KEY_SIGNATURE_KEYS) {
    it(name, () => {
      const key = parseKey(name);
      const chords = defaultCadence(key.mode);
      const voicings = voiceChords(key, chords);
      // Minor's V takes its third from harmonic minor.
      const scale = scaleOfKey({
        tonic: key.tonic,
        mode: key.mode === "minor" ? "harmonic minor" : "major",
      });

      chords.forEach((chord, index) => {
        const tones = chordTones(key, chord);
        // Correctly spelled: the third and fifth are two and four letters above
        // the root, at the quality's intervals, and every tone is in the key.
        expect(
          mod(letterIndex(tones[1].letter) - letterIndex(tones[0].letter), 7),
        ).toBe(2);
        expect(
          mod(letterIndex(tones[2].letter) - letterIndex(tones[0].letter), 7),
        ).toBe(4);
        const root = { ...tones[0], octave: 4 };
        const above = tones
          .slice(1)
          .map((tone) =>
            formatInterval(
              intervalBetween(root, pitchInOctaveFrom(tone, midi(root) + 1)),
            ),
          );
        expect(above).toEqual(EXPECTED_INTERVALS[chord.quality]);
        for (const tone of tones) {
          expect(scale.some((note) => pitchClassesEqual(note, tone))).toBe(
            true,
          );
        }

        const voicing = voicings[index];
        if (voicing === undefined) throw new Error("missing voicing");
        expect(voicingProblems(key, chord, voicing)).toEqual([]);

        const previous = voicings[index - 1];
        if (previous !== undefined) {
          voicing.upper.forEach((voice, voiceIndex) => {
            const before = previous.upper[voiceIndex];
            if (before === undefined) throw new Error("missing voice");
            expect(Math.abs(midi(voice) - midi(before))).toBeLessThanOrEqual(5);
          });
        }
      });
    });
  }
});

// An independent statement of the voice-leading rule, by brute force: every
// combination of one pitch per chord tone in E3..G5, kept if it spans less than
// an octave, then the least total movement and, on a tie, the lowest top note.
function bruteForceClosest(
  tones: readonly PitchClass[],
  previous: UpperVoices,
) {
  const pitchesInRange = (tone: PitchClass): Pitch[] =>
    [1, 2, 3, 4, 5, 6]
      .map((octave) => ({ ...tone, octave }))
      .filter((pitch) => midi(pitch) >= 52 && midi(pitch) <= 79);
  const [a, b, c] = tones.map(pitchesInRange);
  let best: { voices: Pitch[]; movement: number; top: number } | undefined;
  for (const x of a ?? []) {
    for (const y of b ?? []) {
      for (const z of c ?? []) {
        const voices = [x, y, z].sort((p, q) => midi(p) - midi(q));
        const low = voices[0];
        const high = voices[2];
        if (low === undefined || high === undefined) continue;
        if (midi(high) - midi(low) >= 12) continue;
        const movement = voices.reduce((total, voice, index) => {
          const before = elementAt(previous, index);
          return total + Math.abs(midi(voice) - midi(before));
        }, 0);
        if (
          best === undefined ||
          movement < best.movement ||
          (movement === best.movement && midi(high) < best.top)
        ) {
          best = { voices, movement, top: midi(high) };
        }
      }
    }
  }
  return best?.voices.map(formatPitch).join(" ");
}

const SPELLABLE_KEYS: readonly Key[] = ALL_PITCH_CLASSES.filter(
  (tonic) => Math.abs(tonic.accidental) <= 1,
)
  .flatMap((tonic) => MODE_NAMES.map((mode): Key => ({ tonic, mode })))
  .filter((key) => unlessUnspellable(() => scaleOfKey(key)) !== undefined);

describe("voiceChords: random progressions of diatonic triads", () => {
  it("keeps every voicing in range and in close position, and moves least", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...SPELLABLE_KEYS),
        fc.array(fc.integer({ min: 0, max: 6 }), {
          minLength: 1,
          maxLength: 8,
        }),
        (key, indices) => {
          const triads = diatonicTriads(key.mode);
          const chords = indices.map((index) => elementAt(triads, index));
          const voicings = voiceChords(key, chords);
          const problems = voicings.flatMap((voicing, index) => {
            const chord = elementAt(chords, index);
            const tones = chordTones(key, chord);
            const found = voicingProblems(key, chord, voicing);
            const previous = voicings[index - 1];
            const actual = voicing.upper.map(formatPitch).join(" ");
            if (previous === undefined) {
              // First chord: root position, root between G3 and F#4.
              const lowest = voicing.upper[0];
              if (
                !pitchClassesEqual(pitchClassOf(lowest), tones[0]) ||
                midi(lowest) < 55 ||
                midi(lowest) > 66
              ) {
                found.push(
                  `first chord ${actual} is not root position from G3..F#4`,
                );
              }
            } else {
              const expected = bruteForceClosest(tones, previous.upper);
              if (actual !== expected) {
                found.push(
                  `chord ${index + 1} is ${actual}, but the least movement is ${expected}`,
                );
              }
            }
            return found;
          });
          expect(problems).toEqual([]);
        },
      ),
      PROPERTY_RUNS,
    );
  });
});
