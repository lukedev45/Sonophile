"use client";

import { useEffect, useSyncExternalStore } from "react";
import {
  applyThemePreference,
  readThemePreference,
  THEME_PREFERENCES,
  THEME_STORAGE_KEY,
  type ThemePreference,
  writeThemePreference,
} from "./theme";

const listeners = new Set<() => void>();

// Keeps the active selection coherent even when localStorage is unavailable
// (e.g. strict privacy modes that throw on setItem).
let memoryPreference: ThemePreference | null = null;

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  function onStorage(event: StorageEvent): void {
    if (event.key === null || event.key === THEME_STORAGE_KEY) {
      memoryPreference = null;
      listener();
    }
  }
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function getClientSnapshot(): ThemePreference {
  if (memoryPreference !== null) return memoryPreference;
  return readThemePreference(window.localStorage);
}

function getServerSnapshot(): ThemePreference {
  return "system";
}

function setThemePreference(next: ThemePreference): void {
  memoryPreference = next;
  writeThemePreference(window.localStorage, next);
  applyThemePreference(document.documentElement, next);
  for (const listener of listeners) listener();
}

const LABELS: Record<ThemePreference, string> = {
  system: "System",
  light: "Light",
  dark: "Dark",
};

/**
 * Compact 3-way segmented theme control (System / Light / Dark) rendered in
 * the site header. Wraps cleanly on narrow phones and at 200% text zoom.
 */
export function ThemeToggle() {
  const preference = useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot,
  );

  useEffect(() => {
    applyThemePreference(document.documentElement, preference);
  }, [preference]);

  return (
    <div
      role="group"
      aria-label="Theme"
      className="inline-flex flex-wrap items-center rounded-md border border-border-strong bg-surface-subtle p-0.5 text-xs"
    >
      {THEME_PREFERENCES.map((option) => {
        const active = option === preference;
        return (
          <button
            key={option}
            type="button"
            aria-pressed={active}
            onClick={() => setThemePreference(option)}
            className={
              active
                ? "min-h-8 rounded-sm bg-accent px-1.5 py-1 font-medium text-accent-ink sm:px-2"
                : "min-h-8 rounded-sm px-1.5 py-1 font-medium text-ink-secondary hover:text-ink sm:px-2"
            }
          >
            {LABELS[option]}
          </button>
        );
      })}
    </div>
  );
}
