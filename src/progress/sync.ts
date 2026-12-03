import type { SkillId } from "@/exercises";
import type { DailyGoal, LearningSummary, SessionOutcome } from "@/learning";
import type { GuestStore } from "./guest-store";
import {
  type MeReviewResponse,
  meReviewResponseSchema,
  meSummaryResponseSchema,
} from "./guest-summary";
import { type ProgressByLevel, progressResponseSchema } from "./level-progress";
import {
  type Attempt,
  type AttemptUploadResult,
  postAttemptsResponseSchema,
} from "./schema";

/** Maximum attempts sent in one `POST /api/attempts` request. */
export const SYNC_BATCH_SIZE = 100;

export type FetchLike = (
  input: string,
  init?: RequestInit,
) => Promise<Response>;

export type SyncSummary = Readonly<{
  stored: number;
  duplicate: number;
  rejected: number;
  remaining: number;
  failed: boolean;
}>;

export type ServerProgressResult =
  Readonly<{ ok: true; levels: ProgressByLevel }> | Readonly<{ ok: false }>;

export type ServerSummaryResult =
  | Readonly<{
      ok: true;
      summary: LearningSummary;
      sessionOutcome?: SessionOutcome;
    }>
  | Readonly<{ ok: false }>;

export type ServerReviewResult =
  Readonly<{ ok: true; review: MeReviewResponse }> | Readonly<{ ok: false }>;

type BatchUploadOutcome =
  | Readonly<{ ok: true; results: readonly AttemptUploadResult[] }>
  | Readonly<{ ok: false }>;

async function uploadBatch(
  source: "live" | "import",
  attempts: readonly Attempt[],
  fetchFn: FetchLike,
): Promise<BatchUploadOutcome> {
  let response: Response;
  try {
    response = await fetchFn("/api/attempts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source, attempts }),
    });
  } catch {
    return { ok: false };
  }

  if (!response.ok) return { ok: false };

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    return { ok: false };
  }

  const parsed = postAttemptsResponseSchema.safeParse(data);
  if (!parsed.success) return { ok: false };
  return { ok: true, results: parsed.data.results };
}

async function uploadQueue(
  source: "live" | "import",
  queue: readonly Attempt[],
  removeIds: (ids: readonly string[]) => void,
  remainingCount: () => number,
  fetchFn: FetchLike,
): Promise<SyncSummary> {
  let stored = 0;
  let duplicate = 0;
  let rejected = 0;

  for (let offset = 0; offset < queue.length; offset += SYNC_BATCH_SIZE) {
    const chunk = queue.slice(offset, offset + SYNC_BATCH_SIZE);
    const outcome = await uploadBatch(source, chunk, fetchFn);
    if (!outcome.ok) {
      return {
        stored,
        duplicate,
        rejected,
        remaining: remainingCount(),
        failed: true,
      };
    }

    // Confirmed (stored / duplicate) and rejected attempts all leave local
    // storage so confirmed items are not duplicated and invalid ones are not
    // retried forever.
    const settledIds: string[] = [];
    for (const item of outcome.results) {
      settledIds.push(item.id);
      if (item.status === "stored") stored += 1;
      else if (item.status === "duplicate") duplicate += 1;
      else rejected += 1;
    }
    removeIds(settledIds);
  }

  return {
    stored,
    duplicate,
    rejected,
    remaining: remainingCount(),
    failed: false,
  };
}

/**
 * Flushes signed-in attempts queued in `pendingUploads` to `POST /api/attempts`
 * with `source: "live"`. Stops on network or server errors so unsent items stay
 * safely in local storage for the next retry.
 */
export async function flushPendingUploads(
  store: GuestStore,
  fetchFn: FetchLike,
): Promise<SyncSummary> {
  const pending = store.pendingUploads();
  if (pending.length === 0) {
    return {
      stored: 0,
      duplicate: 0,
      rejected: 0,
      remaining: 0,
      failed: false,
    };
  }
  return uploadQueue(
    "live",
    pending,
    (ids) => store.removePending(ids),
    () => store.pendingUploads().length,
    fetchFn,
  );
}

/**
 * Uploads non-declined guest attempts to `POST /api/attempts` with
 * `source: "import"` after explicit user confirmation.
 */
export async function importGuestAttempts(
  store: GuestStore,
  fetchFn: FetchLike,
): Promise<SyncSummary> {
  const importable = store.importableAttempts();
  return uploadQueue(
    "import",
    importable,
    (ids) => store.removeGuestAttempts(ids),
    () => store.importableAttempts().length,
    fetchFn,
  );
}

/** Fetches and validates per-level progress from `GET /api/progress`. */
export async function fetchServerProgress(
  fetchFn: FetchLike,
): Promise<ServerProgressResult> {
  let response: Response;
  try {
    response = await fetchFn("/api/progress", { method: "GET" });
  } catch {
    return { ok: false };
  }

  if (!response.ok) return { ok: false };

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    return { ok: false };
  }

  const parsed = progressResponseSchema.safeParse(data);
  if (!parsed.success) return { ok: false };
  return { ok: true, levels: parsed.data.levels };
}

/**
 * Fetches and validates the signed-in user's server-computed learning summary
 * from `GET /api/me/summary`.
 */
export async function fetchServerSummary(
  fetchFn: FetchLike,
  options: Readonly<{ timeZone?: string; sessionId?: string }> = {},
): Promise<ServerSummaryResult> {
  const params = new URLSearchParams();
  if (options.timeZone !== undefined) params.set("timeZone", options.timeZone);
  if (options.sessionId !== undefined) {
    params.set("sessionId", options.sessionId);
  }
  const query = params.toString();
  const url = query.length > 0 ? `/api/me/summary?${query}` : "/api/me/summary";

  let response: Response;
  try {
    response = await fetchFn(url, { method: "GET" });
  } catch {
    return { ok: false };
  }

  if (!response.ok) return { ok: false };

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    return { ok: false };
  }

  const parsed = meSummaryResponseSchema.safeParse(data);
  if (!parsed.success) return { ok: false };
  return {
    ok: true,
    summary: parsed.data.summary,
    ...(parsed.data.sessionOutcome !== undefined
      ? { sessionOutcome: parsed.data.sessionOutcome }
      : {}),
  };
}

/** Updates a signed-in user's daily session goal via `PUT /api/me/goal`. */
export async function updateServerDailyGoal(
  fetchFn: FetchLike,
  dailyGoal: DailyGoal,
  timeZone?: string,
): Promise<ServerSummaryResult> {
  let response: Response;
  try {
    response = await fetchFn("/api/me/goal", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        timeZone !== undefined ? { dailyGoal, timeZone } : { dailyGoal },
      ),
    });
  } catch {
    return { ok: false };
  }

  if (!response.ok) return { ok: false };

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    return { ok: false };
  }

  const parsed = meSummaryResponseSchema.safeParse(data);
  if (!parsed.success) return { ok: false };
  return { ok: true, summary: parsed.data.summary };
}

/**
 * Fetches a signed-in user's server-selected weighted review questions from
 * `GET /api/me/review`.
 */
export async function fetchServerReview(
  fetchFn: FetchLike,
  options: Readonly<{
    skillId: SkillId;
    seed?: number;
    timeZone?: string;
  }>,
): Promise<ServerReviewResult> {
  const params = new URLSearchParams({ skillId: options.skillId });
  if (options.seed !== undefined) params.set("seed", String(options.seed));
  if (options.timeZone !== undefined) params.set("timeZone", options.timeZone);
  const url = `/api/me/review?${params.toString()}`;

  let response: Response;
  try {
    response = await fetchFn(url, { method: "GET" });
  } catch {
    return { ok: false };
  }

  if (!response.ok) return { ok: false };

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    return { ok: false };
  }

  const parsed = meReviewResponseSchema.safeParse(data);
  if (!parsed.success) return { ok: false };
  return { ok: true, review: parsed.data };
}
