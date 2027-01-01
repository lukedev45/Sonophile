"use client";

import { useSyncExternalStore } from "react";
import { z } from "zod";
import { DEFAULT_INSTRUMENT, INSTRUMENT_IDS, type InstrumentId } from "@/audio";

export const INSTRUMENT_STORAGE_KEY = "sonophile.instrument";

export const instrumentPreferenceSchema = z.enum(INSTRUMENT_IDS);

export type InstrumentStorage = Readonly<{
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}>;

/**
 * Parses a raw stored instrument id through Zod, falling back to
 * `DEFAULT_INSTRUMENT` (`"piano"`) on null, empty, or unknown values.
 */
export function parseInstrumentPreference(raw: unknown): InstrumentId {
  const parsed = instrumentPreferenceSchema.safeParse(raw);
  return parsed.success ? parsed.data : DEFAULT_INSTRUMENT;
}

/** Reads the user's saved instrument safely (never throws if storage is blocked). */
export function readInstrumentPreference(
  storage: Pick<InstrumentStorage, "getItem"> | null | undefined,
): InstrumentId {
  if (storage == null) return DEFAULT_INSTRUMENT;
  try {
    return parseInstrumentPreference(storage.getItem(INSTRUMENT_STORAGE_KEY));
  } catch {
    return DEFAULT_INSTRUMENT;
  }
}

/** Persists the selected instrument id in storage (ignores blocked storage). */
export function writeInstrumentPreference(
  storage: Pick<InstrumentStorage, "setItem"> | null | undefined,
  instrument: InstrumentId,
): void {
  if (storage == null) return;
  try {
    storage.setItem(INSTRUMENT_STORAGE_KEY, instrument);
  } catch {
    // Ignore storage quota or private-mode security errors; the in-memory
    // selection still keeps the current tab consistent.
  }
}

const listeners = new Set<() => void>();
let memoryInstrument: InstrumentId | null = null;

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  function onStorage(event: StorageEvent): void {
    if (event.key === null || event.key === INSTRUMENT_STORAGE_KEY) {
      memoryInstrument = null;
      listener();
    }
  }
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function getClientSnapshot(): InstrumentId {
  if (memoryInstrument !== null) return memoryInstrument;
  return readInstrumentPreference(window.localStorage);
}

function getServerSnapshot(): InstrumentId {
  return DEFAULT_INSTRUMENT;
}

/** Updates the active instrument in memory + localStorage and notifies subscribers. */
export function setInstrumentPreference(next: InstrumentId): void {
  memoryInstrument = next;
  writeInstrumentPreference(window.localStorage, next);
  for (const listener of listeners) listener();
}

/** React hook returning the user's chosen instrument (defaults to `"piano"` on SSR). */
export function useInstrumentPreference(): InstrumentId {
  return useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);
}
