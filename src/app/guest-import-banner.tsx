"use client";

import { useState, useSyncExternalStore } from "react";
import { importGuestAttempts, openGuestStore } from "@/progress";

export type GuestImportBannerProps = Readonly<{
  /** Called after guest attempts are uploaded so the page can refresh server progress. */
  onImported?: () => void;
}>;

const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function notifyChange(): void {
  for (const listener of listeners) listener();
}

// Returns a stable serialized string snapshot so useSyncExternalStore only
// triggers re-renders when the actual set of importable IDs changes.
function getImportableKey(): string {
  const store = openGuestStore(() => window.localStorage);
  return JSON.stringify(
    store.importableAttempts().map((attempt) => attempt.id),
  );
}

function getServerSnapshot(): string {
  return "[]";
}

/**
 * Prompts a signed-in user once per set of local guest attempts:
 * "Add the N questions practised on this device to your account?"
 * Yes uploads them with `source: "import"` and removes confirmed attempts
 * locally; No keeps them locally and stops asking about that set.
 */
export function GuestImportBanner({ onImported }: GuestImportBannerProps) {
  const serializedIds = useSyncExternalStore(
    subscribe,
    getImportableKey,
    getServerSnapshot,
  );
  const importableIds = JSON.parse(serializedIds) as string[];
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (importableIds.length === 0) return null;

  const count = importableIds.length;
  const noun = count === 1 ? "question" : "questions";

  async function handleAccept(): Promise<void> {
    setImporting(true);
    setError(null);
    const store = openGuestStore(() => window.localStorage);
    const result = await importGuestAttempts(store, (url, init) =>
      fetch(url, init),
    );
    setImporting(false);
    notifyChange();

    if (result.failed) {
      setError(
        "Could not upload your local progress right now. Your attempts are still saved on this device.",
      );
      return;
    }
    onImported?.();
  }

  function handleDecline(): void {
    const store = openGuestStore(() => window.localStorage);
    store.declineGuestImport(importableIds);
    notifyChange();
    setError(null);
  }

  return (
    <aside
      aria-label="Import local practice"
      className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-gray-900"
    >
      <p className="font-medium">
        Add the {count} {noun} practised on this device to your account?
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={importing}
          onClick={() => void handleAccept()}
          className="inline-flex min-h-10 items-center justify-center rounded-md bg-black px-4 py-1.5 font-medium text-white disabled:opacity-50"
        >
          {importing ? "Adding..." : "Yes"}
        </button>
        <button
          type="button"
          disabled={importing}
          onClick={handleDecline}
          className="inline-flex min-h-10 items-center justify-center rounded-md border border-gray-300 bg-white px-4 py-1.5 font-medium text-gray-900 hover:bg-gray-50 disabled:opacity-50"
        >
          No
        </button>
      </div>
      {error !== null && (
        <p role="alert" className="mt-2 text-xs text-red-800">
          {error}
        </p>
      )}
    </aside>
  );
}
