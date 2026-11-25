import { migrateGuestProgress } from "./migrate";
import {
  type Attempt,
  GUEST_SCHEMA_VERSION,
  type GuestProgress,
} from "./schema";

// A guest's progress, kept in the browser. Storage can fail in many ways:
// blocked by the browser, full, cleared, changed by another tab or by another
// version of the app. Whatever happens, saving and reading never throw, so a
// session always carries on; at worst its attempts are kept only in memory.
// Nothing here sends data anywhere.

/** Where a guest's progress is stored, with its version inside the value. */
export const GUEST_PROGRESS_KEY = "sonophile.guest";

/**
 * Where a stored value that cannot be read is moved before a fresh store
 * replaces it, so it can still be recovered by hand. A later unreadable value
 * replaces an earlier one.
 */
export const UNREADABLE_PROGRESS_KEY = "sonophile.guest.unreadable";

/** The part of the Web Storage API the store uses, as in localStorage. */
export type KeyValueStorage = Readonly<{
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}>;

export type GuestStore = Readonly<{
  /**
   * Saves a finished question's attempt. If it cannot be saved now, it is
   * kept in memory and saved with the next attempt that can be.
   */
  save: (attempt: Attempt) => void;
  /** Every attempt, oldest first: those stored, then those kept in memory. */
  attempts: () => Attempt[];
}>;

type Stored =
  /** Storage is missing or threw, so what it holds is unknown. */
  | Readonly<{ status: "unavailable" }>
  | Readonly<{ status: "empty" }>
  | Readonly<{ status: "readable"; progress: GuestProgress }>
  | Readonly<{ status: "unreadable"; raw: string }>
  /** Written by a newer version of the app: never overwritten. */
  | Readonly<{ status: "newer" }>;

/**
 * The guest store, over the storage `getStorage` returns. It is called on
 * every read and write, inside the guard, because in some browsers just
 * reading window.localStorage throws when storage is blocked: pass
 * `() => window.localStorage`.
 */
export function openGuestStore(getStorage: () => KeyValueStorage): GuestStore {
  // Attempts that could not be saved yet, oldest first.
  let unsaved: Attempt[] = [];

  function read(): Stored {
    let raw: string | null;
    try {
      raw = getStorage().getItem(GUEST_PROGRESS_KEY);
    } catch {
      return { status: "unavailable" };
    }
    if (raw === null) return { status: "empty" };

    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      return { status: "unreadable", raw };
    }
    const result = migrateGuestProgress(data);
    switch (result.status) {
      case "current":
        return { status: "readable", progress: result.progress };
      case "newer":
        return { status: "newer" };
      case "invalid":
        return { status: "unreadable", raw };
    }
  }

  // Whether the value was stored. Writes are re-read on the next save, never
  // trusted from memory.
  function write(key: string, value: string): boolean {
    try {
      getStorage().setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }

  function writeAttempts(attempts: Attempt[]): boolean {
    const progress: GuestProgress = {
      schemaVersion: GUEST_SCHEMA_VERSION,
      attempts,
    };
    return write(GUEST_PROGRESS_KEY, JSON.stringify(progress));
  }

  // Adds these attempts to whatever is stored now, which another tab may have
  // changed since the last save. Returns whether they were saved.
  function append(attempts: Attempt[]): boolean {
    const stored = read();
    switch (stored.status) {
      case "unavailable":
      case "newer":
        return false;
      case "empty":
        return writeAttempts(attempts);
      case "readable":
        return writeAttempts([...stored.progress.attempts, ...attempts]);
      case "unreadable":
        // Never replace the bad value without a copy of it.
        return (
          write(UNREADABLE_PROGRESS_KEY, stored.raw) && writeAttempts(attempts)
        );
    }
  }

  return {
    save(attempt) {
      const waiting = [...unsaved, attempt];
      unsaved = append(waiting) ? [] : waiting;
    },
    attempts() {
      const stored = read();
      const saved =
        stored.status === "readable" ? stored.progress.attempts : [];
      return [...saved, ...unsaved];
    },
  };
}
