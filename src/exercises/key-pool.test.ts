import { describe, expect, it } from "vitest";
import { chroma, formatKey } from "@/theory";
import { KEY_POOLS, MAJOR_KEY_POOL } from "./key-pool";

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

describe("KEY_POOLS", () => {
  it("exposes MAJOR_KEY_POOL under the 'major' key pool id", () => {
    expect(KEY_POOLS.major).toBe(MAJOR_KEY_POOL);
    expect(KEY_POOLS.major.every((key) => key.mode === "major")).toBe(true);
  });
});
