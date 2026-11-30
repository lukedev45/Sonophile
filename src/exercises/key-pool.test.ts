import { describe, expect, it } from "vitest";
import { chroma, formatKey, scaleOfKey } from "@/theory";
import { KEY_POOLS, MAJOR_KEY_POOL, MINOR_KEY_POOL } from "./key-pool";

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

describe("KEY_POOLS", () => {
  it("exposes each named key pool with keys matching its mode", () => {
    expect(KEY_POOLS.major).toBe(MAJOR_KEY_POOL);
    expect(KEY_POOLS.major.every((key) => key.mode === "major")).toBe(true);
    expect(KEY_POOLS.minor).toBe(MINOR_KEY_POOL);
    expect(KEY_POOLS.minor.every((key) => key.mode === "minor")).toBe(true);
  });
});
