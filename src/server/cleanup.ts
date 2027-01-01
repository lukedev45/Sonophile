import "server-only";
import { getDb } from "./db";

/** Minimum interval between automatic expired session/verification cleanups (1 hour). */
export const AUTH_CLEANUP_INTERVAL_MS = 60 * 60 * 1000;

let lastPruneMs: number | null = null;
let inFlight = false;

export type PrunedAuthCounts = Readonly<{
  sessions: number;
  verifications: number;
}>;

/**
 * Deletes expired `session` rows and expired unused `verification` tokens so
 * retention matches the privacy notice.
 */
export async function pruneExpiredAuthRowsNow(
  now: Date = new Date(),
): Promise<PrunedAuthCounts> {
  const db = getDb();
  const [deletedSessions, deletedVerifications] = await Promise.all([
    db.session.deleteMany({ where: { expiresAt: { lt: now } } }),
    db.verification.deleteMany({ where: { expiresAt: { lt: now } } }),
  ]);
  return {
    sessions: deletedSessions.count,
    verifications: deletedVerifications.count,
  };
}

/**
 * Fires expired session and verification cleanup at most once per
 * `AUTH_CLEANUP_INTERVAL_MS`, non-blocking and never overlapping in-flight runs.
 */
export function maybePruneExpiredAuthRows(
  options: Readonly<{
    now?: Date;
    prune?: (now: Date) => Promise<unknown>;
  }> = {},
): void {
  const now = options.now ?? new Date();
  const nowMs = now.getTime();
  if (inFlight) return;
  if (lastPruneMs !== null && nowMs - lastPruneMs < AUTH_CLEANUP_INTERVAL_MS) {
    return;
  }

  lastPruneMs = nowMs;
  inFlight = true;
  const runPrune = options.prune ?? pruneExpiredAuthRowsNow;

  void runPrune(now)
    .catch((error: unknown) => {
      console.error("Expired auth cleanup failed:", error);
    })
    .finally(() => {
      inFlight = false;
    });
}

/** Resets throttle state between unit and integration tests. */
export function resetCleanupForTests(): void {
  lastPruneMs = null;
  inFlight = false;
}
