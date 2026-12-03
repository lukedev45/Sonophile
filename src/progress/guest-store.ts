import { type DailyGoal, DEFAULT_DAILY_GOAL } from "@/learning";
import { migrateGuestProgress } from "./migrate";
import {
  type Attempt,
  GUEST_SCHEMA_VERSION,
  type GuestProgress,
} from "./schema";

// Local progress and outbox storage in the browser. Storage can fail in many
// ways: blocked by the browser, full, cleared, changed by another tab or by a
// newer version of the app. Whatever happens, reading and writing never throw,
// so a session always carries on; at worst attempts stay in memory until
// storage accepts a write.

/** Where local progress and the signed-in outbox are stored, versioned inside. */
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
   * Saves a finished guest question's attempt locally. If it cannot be saved
   * now, it is kept in memory and saved with the next attempt that can be.
   */
  save: (attempt: Attempt) => void;
  /** Every guest attempt, oldest first: those stored, then those kept in memory. */
  attempts: () => Attempt[];
  /** Guest's daily session goal (1, 2 or 3 finished sessions per local day). */
  dailyGoal: () => DailyGoal;
  /** Updates the guest's daily session goal locally (or in memory if storage fails). */
  setDailyGoal: (goal: DailyGoal) => void;
  /**
   * Saves a finished signed-in question's attempt into the local outbox before
   * uploading to the server, so nothing is lost if the network drops.
   */
  enqueuePending: (attempt: Attempt) => void;
  /** Every unsent signed-in attempt, oldest first. */
  pendingUploads: () => Attempt[];
  /** Removes confirmed or rejected signed-in attempt ids from the local outbox. */
  removePending: (ids: readonly string[]) => void;
  /** Guest attempts that have not been declined for import on this device. */
  importableAttempts: () => Attempt[];
  /** Removes uploaded or rejected guest attempt ids from local guest storage. */
  removeGuestAttempts: (ids: readonly string[]) => void;
  /** Keeps the named guest attempts locally and stops prompting to import them. */
  declineGuestImport: (ids: readonly string[]) => void;
}>;

type Stored =
  /** Storage is missing or threw, so what it holds is unknown. */
  | Readonly<{ status: "unavailable" }>
  | Readonly<{ status: "empty" }>
  | Readonly<{ status: "readable"; progress: GuestProgress }>
  | Readonly<{ status: "unreadable"; raw: string }>
  /** Written by a newer version of the app: never overwritten. */
  | Readonly<{ status: "newer" }>;

function emptyProgress(): GuestProgress {
  return {
    schemaVersion: GUEST_SCHEMA_VERSION,
    dailyGoal: DEFAULT_DAILY_GOAL,
    attempts: [],
    pendingUploads: [],
    declinedImportIds: [],
  };
}

/**
 * The local progress and outbox store, over the storage `getStorage` returns.
 * Called on every read and write inside a guard because reading
 * `window.localStorage` itself throws in browsers with blocked storage.
 */
export function openGuestStore(getStorage: () => KeyValueStorage): GuestStore {
  // Attempts and goal updates that could not be persisted yet.
  let unsavedGuest: Attempt[] = [];
  let unsavedPending: Attempt[] = [];
  let unsavedDailyGoal: DailyGoal | null = null;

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

  function write(key: string, value: string): boolean {
    try {
      getStorage().setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }

  function writeProgress(progress: GuestProgress): boolean {
    return write(GUEST_PROGRESS_KEY, JSON.stringify(progress));
  }

  // Re-reads storage before applying an additive update so concurrent tabs do
  // not overwrite each other. Backs up unreadable data before starting afresh.
  function mutateAdditive(
    update: (current: GuestProgress) => GuestProgress,
  ): boolean {
    const stored = read();
    switch (stored.status) {
      case "unavailable":
      case "newer":
        return false;
      case "empty":
        return writeProgress(update(emptyProgress()));
      case "readable":
        return writeProgress(update(stored.progress));
      case "unreadable":
        return (
          write(UNREADABLE_PROGRESS_KEY, stored.raw) &&
          writeProgress(update(emptyProgress()))
        );
    }
  }

  // Applies a non-destructive update only when current readable data exists.
  function mutateExisting(
    update: (current: GuestProgress) => GuestProgress,
  ): void {
    const stored = read();
    if (stored.status !== "readable") return;
    writeProgress(update(stored.progress));
  }

  return {
    save(attempt) {
      const waiting = [...unsavedGuest, attempt];
      const ok = mutateAdditive((current) => ({
        ...current,
        attempts: [...current.attempts, ...waiting],
      }));
      unsavedGuest = ok ? [] : waiting;
    },

    attempts() {
      const stored = read();
      const saved =
        stored.status === "readable" ? stored.progress.attempts : [];
      return [...saved, ...unsavedGuest];
    },

    dailyGoal() {
      if (unsavedDailyGoal !== null) return unsavedDailyGoal;
      const stored = read();
      return stored.status === "readable"
        ? stored.progress.dailyGoal
        : DEFAULT_DAILY_GOAL;
    },

    setDailyGoal(goal) {
      const ok = mutateAdditive((current) => ({
        ...current,
        dailyGoal: goal,
      }));
      unsavedDailyGoal = ok ? null : goal;
    },

    enqueuePending(attempt) {
      const waiting = [...unsavedPending, attempt];
      const ok = mutateAdditive((current) => ({
        ...current,
        pendingUploads: [...current.pendingUploads, ...waiting],
      }));
      unsavedPending = ok ? [] : waiting;
    },

    pendingUploads() {
      const stored = read();
      const saved =
        stored.status === "readable" ? stored.progress.pendingUploads : [];
      return [...saved, ...unsavedPending];
    },

    removePending(ids) {
      if (ids.length === 0) return;
      const removeSet = new Set(ids);
      unsavedPending = unsavedPending.filter(
        (attempt) => !removeSet.has(attempt.id),
      );
      mutateExisting((current) => ({
        ...current,
        pendingUploads: current.pendingUploads.filter(
          (attempt) => !removeSet.has(attempt.id),
        ),
      }));
    },

    importableAttempts() {
      const stored = read();
      const declined =
        stored.status === "readable"
          ? new Set(stored.progress.declinedImportIds)
          : new Set<string>();
      const saved =
        stored.status === "readable" ? stored.progress.attempts : [];
      return [...saved, ...unsavedGuest].filter(
        (attempt) => !declined.has(attempt.id),
      );
    },

    removeGuestAttempts(ids) {
      if (ids.length === 0) return;
      const removeSet = new Set(ids);
      unsavedGuest = unsavedGuest.filter(
        (attempt) => !removeSet.has(attempt.id),
      );
      mutateExisting((current) => ({
        ...current,
        attempts: current.attempts.filter(
          (attempt) => !removeSet.has(attempt.id),
        ),
        declinedImportIds: current.declinedImportIds.filter(
          (id) => !removeSet.has(id),
        ),
      }));
    },

    declineGuestImport(ids) {
      if (ids.length === 0) return;
      mutateExisting((current) => ({
        ...current,
        declinedImportIds: [...new Set([...current.declinedImportIds, ...ids])],
      }));
    },
  };
}
