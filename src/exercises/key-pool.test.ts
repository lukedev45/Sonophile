import { describe, expect, it } from "vitest";
import {
  type Accidental,
  cadenceTimeline,
  chordTones,
  chroma,
  defaultCadence,
  formatKey,
  type Key,
  LETTERS,
  type ModeName,
  scaleOfKey,
} from "@/theory";
import {
  DORIAN_KEY_POOL,
  KEY_POOLS,
  LYDIAN_KEY_POOL,
  MAJOR_KEY_POOL,
  MINOR_KEY_POOL,
  MIXOLYDIAN_KEY_POOL,
  PHRYGIAN_KEY_POOL,
} from "./key-pool";

// The fewest accidentals any enharmonic spelling of this tonic sound needs in `mode`.
function fewestAccidentals(targetChroma: number, mode: ModeName): number {
  const accidentals: readonly Accidental[] = [-1, 0, 1];
  let best = Number.POSITIVE_INFINITY;
  for (const letter of LETTERS) {
    for (const accidental of accidentals) {
      const tonic = { letter, accidental };
      if (chroma(tonic) !== targetChroma) continue;
      const scale = scaleOfKey({ tonic, mode });
      if (!scale.every((note) => Math.abs(note.accidental) <= 1)) continue;
      const count = scale.filter((note) => note.accidental !== 0).length;
      if (count < best) best = count;
    }
  }
  return best;
}

function checkModalPool(pool: readonly Key[], mode: ModeName): void {
  expect(pool).toHaveLength(12);
  expect(new Set(pool.map((key) => chroma(key.tonic))).size).toBe(12);
  for (const key of pool) {
    expect(key.mode).toBe(mode);
    const scale = scaleOfKey(key);
    expect(
      scale.every((note) => Math.abs(note.accidental) <= 1),
      formatKey(key),
    ).toBe(true);
    const accidentals = scale.filter((note) => note.accidental !== 0).length;
    expect(accidentals, formatKey(key)).toBe(
      fewestAccidentals(chroma(key.tonic), mode),
    );
    for (const chord of defaultCadence(mode)) {
      expect(
        chordTones(key, chord).every((note) => Math.abs(note.accidental) <= 1),
        `${formatKey(key)} vamp`,
      ).toBe(true);
    }
    expect(() => cadenceTimeline(key), formatKey(key)).not.toThrow();
  }
}

describe("MAJOR_KEY_POOL", () => {
  it("is the brief's 12 major keys with their common spellings, in order", () => {
    // The order is part of every question: the key is drawn by its index.
    expect(MAJOR_KEY_POOL.map(formatKey)).toEqual([
      "C major",
      "G major",
      "D major",
      "A major",
      "E major",
      "B major",
      "F# major",
      "Db major",
      "Ab major",
      "Eb major",
      "Bb major",
      "F major",
    ]);
  });

  it("has each of the 12 tonic sounds exactly once", () => {
    const sounds = new Set(MAJOR_KEY_POOL.map((key) => chroma(key.tonic)));
    expect(sounds.size).toBe(12);
  });
});

describe("MINOR_KEY_POOL", () => {
  it("is the brief's 12 minor keys with their common spellings, in order", () => {
    // The order is part of every question: the key is drawn by its index.
    // Eb minor is chosen over D# minor (both six accidentals).
    expect(MINOR_KEY_POOL.map(formatKey)).toEqual([
      "A minor",
      "E minor",
      "B minor",
      "F# minor",
      "C# minor",
      "G# minor",
      "Eb minor",
      "Bb minor",
      "F minor",
      "C minor",
      "G minor",
      "D minor",
    ]);
  });

  it("has each of the 12 tonic sounds once, with no double accidentals in any scale", () => {
    const sounds = new Set(MINOR_KEY_POOL.map((key) => chroma(key.tonic)));
    expect(sounds.size).toBe(12);
    for (const key of MINOR_KEY_POOL) {
      expect(
        scaleOfKey(key).every((note) => Math.abs(note.accidental) <= 1),
        formatKey(key),
      ).toBe(true);
    }
  });
});

describe("modal key pools", () => {
  it("lists the 12 dorian keys in circle-of-fifths order", () => {
    expect(DORIAN_KEY_POOL.map(formatKey)).toEqual([
      "D dorian",
      "A dorian",
      "E dorian",
      "B dorian",
      "F# dorian",
      "C# dorian",
      "Ab dorian",
      "Eb dorian",
      "Bb dorian",
      "F dorian",
      "C dorian",
      "G dorian",
    ]);
    checkModalPool(DORIAN_KEY_POOL, "dorian");
  });

  it("lists the 12 mixolydian keys in circle-of-fifths order", () => {
    expect(MIXOLYDIAN_KEY_POOL.map(formatKey)).toEqual([
      "G mixolydian",
      "D mixolydian",
      "A mixolydian",
      "E mixolydian",
      "B mixolydian",
      "F# mixolydian",
      "Db mixolydian",
      "Ab mixolydian",
      "Eb mixolydian",
      "Bb mixolydian",
      "F mixolydian",
      "C mixolydian",
    ]);
    checkModalPool(MIXOLYDIAN_KEY_POOL, "mixolydian");
  });

  it("lists the 12 lydian keys in circle-of-fifths order", () => {
    expect(LYDIAN_KEY_POOL.map(formatKey)).toEqual([
      "F lydian",
      "C lydian",
      "G lydian",
      "D lydian",
      "A lydian",
      "E lydian",
      "B lydian",
      "Gb lydian",
      "Db lydian",
      "Ab lydian",
      "Eb lydian",
      "Bb lydian",
    ]);
    checkModalPool(LYDIAN_KEY_POOL, "lydian");
  });

  it("lists the 12 phrygian keys in circle-of-fifths order", () => {
    expect(PHRYGIAN_KEY_POOL.map(formatKey)).toEqual([
      "E phrygian",
      "B phrygian",
      "F# phrygian",
      "C# phrygian",
      "G# phrygian",
      "D# phrygian",
      "Bb phrygian",
      "F phrygian",
      "C phrygian",
      "G phrygian",
      "D phrygian",
      "A phrygian",
    ]);
    checkModalPool(PHRYGIAN_KEY_POOL, "phrygian");
  });
});

describe("KEY_POOLS", () => {
  it("exposes each named key pool with keys matching its mode", () => {
    expect(KEY_POOLS.major).toBe(MAJOR_KEY_POOL);
    expect(KEY_POOLS.minor).toBe(MINOR_KEY_POOL);
    expect(KEY_POOLS.dorian).toBe(DORIAN_KEY_POOL);
    expect(KEY_POOLS.mixolydian).toBe(MIXOLYDIAN_KEY_POOL);
    expect(KEY_POOLS.lydian).toBe(LYDIAN_KEY_POOL);
    expect(KEY_POOLS.phrygian).toBe(PHRYGIAN_KEY_POOL);
    for (const [mode, pool] of Object.entries(KEY_POOLS)) {
      expect(pool.every((key) => key.mode === mode)).toBe(true);
    }
  });
});
