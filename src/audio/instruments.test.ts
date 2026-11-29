import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { midiNumber, parsePitch } from "@/theory";
import {
  DEFAULT_INSTRUMENT,
  INSTRUMENT_IDS,
  INSTRUMENTS,
  instrumentLabel,
} from "./instruments";

const PUBLIC = join(process.cwd(), "public");

describe("the instrument registry", () => {
  it("has an entry for every instrument ID", () => {
    expect(Object.keys(INSTRUMENTS).sort()).toEqual([...INSTRUMENT_IDS].sort());
    expect(INSTRUMENT_IDS).toContain(DEFAULT_INSTRUMENT);
    for (const id of INSTRUMENT_IDS) {
      expect(INSTRUMENTS[id].id).toBe(id);
      expect(instrumentLabel(id).length).toBeGreaterThan(0);
    }
  });

  it.each(INSTRUMENT_IDS)("serves %s from a versioned folder", (id) => {
    expect(INSTRUMENTS[id].baseUrl).toMatch(
      new RegExp(`^/samples/${id}/v[0-9]+/$`),
    );
  });

  it.each(INSTRUMENT_IDS)("has every %s sample file on disk", (id) => {
    const instrument = INSTRUMENTS[id];
    for (const file of Object.values(instrument.samples)) {
      expect(existsSync(join(PUBLIC, instrument.baseUrl, file)), file).toBe(
        true,
      );
    }
  });
});

describe("piano", () => {
  it("has the Salamander recording grid: every three semitones from C2 to C6", () => {
    const midis = Object.keys(INSTRUMENTS.piano.samples).map((note) =>
      midiNumber(parsePitch(note)),
    );
    expect(midis).toEqual(
      Array.from({ length: 17 }, (_, index) => 36 + index * 3),
    );
  });

  it("names files without '#', which would start a URL fragment", () => {
    for (const file of Object.values(INSTRUMENTS.piano.samples)) {
      expect(file).toMatch(/^[A-G]s?[0-9]\.mp3$/);
    }
  });
});
