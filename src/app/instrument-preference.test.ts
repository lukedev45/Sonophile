import { describe, expect, it } from "vitest";
import { DEFAULT_INSTRUMENT } from "@/audio";
import {
  INSTRUMENT_STORAGE_KEY,
  type InstrumentStorage,
  parseInstrumentPreference,
  readInstrumentPreference,
  writeInstrumentPreference,
} from "./instrument-preference";

function memoryStorage(initial: Record<string, string> = {}): {
  storage: InstrumentStorage;
  map: Map<string, string>;
} {
  const map = new Map(Object.entries(initial));
  return {
    map,
    storage: {
      getItem: (key) => map.get(key) ?? null,
      setItem: (key, value) => {
        map.set(key, value);
      },
    },
  };
}

describe("instrument preference helpers", () => {
  it("accepts known instrument ids and falls back to DEFAULT_INSTRUMENT otherwise", () => {
    expect(parseInstrumentPreference("piano")).toBe("piano");
    expect(parseInstrumentPreference("electric-piano")).toBe("electric-piano");
    expect(parseInstrumentPreference(null)).toBe(DEFAULT_INSTRUMENT);
    expect(parseInstrumentPreference("")).toBe(DEFAULT_INSTRUMENT);
    expect(parseInstrumentPreference("kazoo")).toBe(DEFAULT_INSTRUMENT);
    expect(parseInstrumentPreference(42)).toBe(DEFAULT_INSTRUMENT);
  });

  it("reads and writes safely against storage, ignoring storage exceptions", () => {
    const { storage, map } = memoryStorage();
    expect(readInstrumentPreference(undefined)).toBe(DEFAULT_INSTRUMENT);
    expect(readInstrumentPreference(storage)).toBe(DEFAULT_INSTRUMENT);

    writeInstrumentPreference(storage, "electric-piano");
    expect(map.get(INSTRUMENT_STORAGE_KEY)).toBe("electric-piano");
    expect(readInstrumentPreference(storage)).toBe("electric-piano");

    const broken: InstrumentStorage = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    expect(readInstrumentPreference(broken)).toBe(DEFAULT_INSTRUMENT);
    expect(() =>
      writeInstrumentPreference(broken, "electric-piano"),
    ).not.toThrow();
  });
});
