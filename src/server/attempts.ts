import "server-only";
import { z } from "zod";
import { recheckAnswers } from "@/exercises";
import {
  type Attempt,
  computeLevelProgress,
  harmonyAttemptSchema,
  melodyAttemptSchema,
  type ProgressByLevel,
  sessionKindSchema,
  timeZoneSchema,
} from "@/progress";
import { getAuth, getServerSession, type SonophileAuth } from "./auth";
import { getDb } from "./db";
import { getAuthEnv, isAuthConfigured } from "./env";
import {
  apiError,
  checkJsonContentType,
  checkOrigin,
  MAX_JSON_BODY_BYTES,
  NO_STORE_HEADERS,
  readJsonBodyWithLimit,
} from "./http";
import {
  attemptsRateLimiter,
  progressRateLimiter,
  type RateLimiter,
  rateLimitResponse,
} from "./rate-limit";

/** Maximum attempts accepted in a single `POST /api/attempts` batch. */
export const MAX_ATTEMPTS_PER_BATCH = 100;

/** Client `answered_at` older than 1 year is replaced with `received_at`. */
export const MAX_ANSWERED_AT_AGE_MS = 365 * 24 * 60 * 60 * 1000;

/** Client `answered_at` more than 5 minutes ahead is replaced with `received_at`. */
export const MAX_ANSWERED_AT_FUTURE_MS = 5 * 60 * 1000;

// Accepts v4 attempts directly and defaults omitted `sessionKind` / `timeZone`
// so tabs left open during a rolling Phase 4 -> Phase 5 deploy still sync cleanly,
// while any provided non-null `timeZone` not recognised by Intl is rejected.
const apiAttemptSchema = z.discriminatedUnion("exercise", [
  melodyAttemptSchema.extend({
    sessionKind: sessionKindSchema.optional().default("level"),
    timeZone: timeZoneSchema.nullable().optional().default(null),
  }),
  harmonyAttemptSchema.extend({
    sessionKind: sessionKindSchema.optional().default("level"),
    timeZone: timeZoneSchema.nullable().optional().default(null),
  }),
]);

const postAttemptsRequestSchema = z.strictObject({
  source: z.enum(["live", "import"]),
  attempts: z.array(apiAttemptSchema).min(1).max(MAX_ATTEMPTS_PER_BATCH),
});

export type AttemptResult =
  | Readonly<{ id: string; status: "stored" }>
  | Readonly<{ id: string; status: "duplicate" }>
  | Readonly<{ id: string; status: "rejected"; reason: string }>;

export type AttemptsRouteDependencies = Readonly<{
  auth?: SonophileAuth;
  siteOrigin?: string;
  now?: () => Date;
  postRateLimiter?: RateLimiter;
  getRateLimiter?: RateLimiter;
}>;

/**
 * Keeps the client's `answeredAt` timestamp when it falls within
 * `[receivedAt - 1 year, receivedAt + 5 minutes]`; otherwise replaces it with
 * `receivedAt`.
 */
export function clampAnsweredAt(answeredAtIso: string, receivedAt: Date): Date {
  const parsedMs = Date.parse(answeredAtIso);
  const receivedMs = receivedAt.getTime();
  if (
    !Number.isFinite(parsedMs) ||
    parsedMs < receivedMs - MAX_ANSWERED_AT_AGE_MS ||
    parsedMs > receivedMs + MAX_ANSWERED_AT_FUTURE_MS
  ) {
    return receivedAt;
  }
  return new Date(parsedMs);
}

function hasSequentialPositions(attempt: Attempt): boolean {
  return attempt.items.every((item, index) => item.position === index);
}

type PendingAttemptCreate = Readonly<{
  index: number;
  duplicateIndices: number[];
  attemptRow: Readonly<{
    id: string;
    userId: string;
    sessionId: string | null;
    sessionKind: "level" | "review";
    exercise: "melody" | "harmony";
    levelId: string;
    seed: number;
    generatorVersion: number;
    key: string;
    instrument: string;
    fullyCorrect: boolean;
    responseTimeMs: number;
    cadenceReplays: number;
    questionReplays: number;
    answeredAt: Date;
    timeZone: string | null;
    receivedAt: Date;
    source: "live" | "import";
  }>;
  itemRows: ReadonlyArray<
    Readonly<{
      attemptId: string;
      position: number;
      asked: string;
      askedPosition: number | null;
      given: string;
      correct: boolean;
    }>
  >;
}>;

async function ingestAttemptBatch(
  userId: string,
  source: "live" | "import",
  attempts: readonly Attempt[],
  receivedAt: Date,
): Promise<AttemptResult[]> {
  const db = getDb();
  const uniqueIds = [...new Set(attempts.map((attempt) => attempt.id))];
  const existingRows = await db.attempt.findMany({
    where: { id: { in: uniqueIds } },
    select: { id: true, userId: true },
  });
  const existingOwnerById = new Map(
    existingRows.map((row) => [row.id, row.userId]),
  );

  const results: AttemptResult[] = new Array<AttemptResult>(attempts.length);
  const pendingById = new Map<string, PendingAttemptCreate>();
  const pendingCreates: PendingAttemptCreate[] = [];
  const rejectedReasonById = new Map<string, string>();

  for (let index = 0; index < attempts.length; index += 1) {
    const attempt = attempts[index];
    if (attempt === undefined) continue;

    const existingOwner = existingOwnerById.get(attempt.id);
    if (existingOwner !== undefined) {
      results[index] =
        existingOwner === userId
          ? { id: attempt.id, status: "duplicate" }
          : // Never reveal that another user owns this UUID.
            { id: attempt.id, status: "rejected", reason: "rejected" };
      continue;
    }

    const priorPending = pendingById.get(attempt.id);
    if (priorPending !== undefined) {
      priorPending.duplicateIndices.push(index);
      results[index] = { id: attempt.id, status: "duplicate" };
      continue;
    }

    const priorRejection = rejectedReasonById.get(attempt.id);
    if (priorRejection !== undefined) {
      results[index] = {
        id: attempt.id,
        status: "rejected",
        reason: priorRejection,
      };
      continue;
    }

    if (!hasSequentialPositions(attempt)) {
      rejectedReasonById.set(attempt.id, "invalid_positions");
      results[index] = {
        id: attempt.id,
        status: "rejected",
        reason: "invalid_positions",
      };
      continue;
    }

    const rechecked = recheckAnswers({
      levelId: attempt.levelId,
      seed: attempt.seed,
      generatorVersion: attempt.generatorVersion,
      key: attempt.key,
      exercise: attempt.exercise,
      given: attempt.items.map((item) => item.given),
    });

    if (!rechecked.ok) {
      rejectedReasonById.set(attempt.id, rechecked.reason);
      results[index] = {
        id: attempt.id,
        status: "rejected",
        reason: rechecked.reason,
      };
      continue;
    }

    const answeredAt = clampAnsweredAt(attempt.answeredAt, receivedAt);
    const { question, marks, fullyCorrect } = rechecked;
    const itemRows = marks.map((mark, position) => ({
      attemptId: attempt.id,
      position,
      asked: mark.asked,
      askedPosition:
        question.exercise === "melody"
          ? (question.items[position]?.position ?? null)
          : null,
      given: mark.given,
      correct: mark.correct,
    }));

    const pending: PendingAttemptCreate = {
      index,
      duplicateIndices: [],
      attemptRow: {
        id: attempt.id,
        userId,
        sessionId: attempt.sessionId,
        sessionKind: attempt.sessionKind,
        exercise: question.exercise,
        levelId: question.levelId,
        seed: question.seed,
        generatorVersion: question.generatorVersion,
        key: attempt.key,
        instrument: attempt.instrument,
        fullyCorrect,
        responseTimeMs: attempt.responseTimeMs,
        cadenceReplays: attempt.cadenceReplays,
        questionReplays: attempt.questionReplays,
        answeredAt,
        timeZone: attempt.timeZone,
        receivedAt,
        source,
      },
      itemRows,
    };

    pendingById.set(attempt.id, pending);
    pendingCreates.push(pending);
    results[index] = { id: attempt.id, status: "stored" };
  }

  if (pendingCreates.length === 0) {
    return results;
  }

  await db.$transaction(async (tx) => {
    const created = await tx.attempt.createManyAndReturn({
      data: pendingCreates.map((pending) => pending.attemptRow),
      skipDuplicates: true,
      select: { id: true },
    });
    const createdIds = new Set(created.map((row) => row.id));

    const itemsToInsert = pendingCreates
      .filter((pending) => createdIds.has(pending.attemptRow.id))
      .flatMap((pending) => pending.itemRows);

    if (itemsToInsert.length > 0) {
      await tx.attemptItem.createMany({ data: itemsToInsert });
    }

    const raced = pendingCreates.filter(
      (pending) => !createdIds.has(pending.attemptRow.id),
    );
    if (raced.length > 0) {
      const winners = await tx.attempt.findMany({
        where: { id: { in: raced.map((pending) => pending.attemptRow.id) } },
        select: { id: true, userId: true },
      });
      const winnerById = new Map(winners.map((row) => [row.id, row.userId]));

      for (const pending of raced) {
        const outcome: AttemptResult =
          winnerById.get(pending.attemptRow.id) === userId
            ? { id: pending.attemptRow.id, status: "duplicate" }
            : {
                id: pending.attemptRow.id,
                status: "rejected",
                reason: "rejected",
              };
        results[pending.index] = outcome;
        for (const dupIndex of pending.duplicateIndices) {
          results[dupIndex] = outcome;
        }
      }
    }
  });

  return results;
}

/** Loads server-checked attempts for `userId` and computes per-level progress. */
export async function loadUserProgress(
  userId: string,
): Promise<ProgressByLevel> {
  const db = getDb();
  const rows = await db.attempt.findMany({
    where: { userId },
    select: {
      levelId: true,
      sessionId: true,
      answeredAt: true,
      items: {
        select: { correct: true },
      },
    },
  });

  return computeLevelProgress(
    rows.map((row) => ({
      levelId: row.levelId,
      sessionId: row.sessionId,
      answeredAt: row.answeredAt.toISOString(),
      items: row.items,
    })),
  );
}

function resolveSiteOrigin(explicit?: string): string {
  return explicit ?? new URL(getAuthEnv().BETTER_AUTH_URL).origin;
}

/** Handles `POST /api/attempts`. */
export async function handlePostAttempts(
  request: Request,
  deps: AttemptsRouteDependencies = {},
): Promise<Response> {
  if (deps.auth === undefined && !isAuthConfigured()) {
    return apiError(
      503,
      "auth_unavailable",
      "Accounts are not configured on this server.",
    );
  }

  const originError = checkOrigin(request, resolveSiteOrigin(deps.siteOrigin), {
    requireOrigin: true,
  });
  if (originError !== null) return originError;

  const contentTypeError = checkJsonContentType(request);
  if (contentTypeError !== null) return contentTypeError;

  const auth = deps.auth ?? getAuth();
  const session = await getServerSession(request.headers, auth);
  if (session === null) {
    return apiError(401, "unauthorized", "Sign in required.");
  }

  const postDecision = (deps.postRateLimiter ?? attemptsRateLimiter).consume(
    session.user.id,
  );
  if (!postDecision.allowed) {
    return rateLimitResponse(postDecision.retryAfterSeconds);
  }

  const parsedBody = await readJsonBodyWithLimit(request, MAX_JSON_BODY_BYTES);
  if (!parsedBody.ok) return parsedBody.response;

  const validated = postAttemptsRequestSchema.safeParse(parsedBody.data);
  if (!validated.success) {
    return apiError(
      400,
      "invalid_request",
      "Request must contain source ('live' or 'import') and 1 to 100 valid attempts.",
    );
  }

  const receivedAt = (deps.now ?? (() => new Date()))();
  const results = await ingestAttemptBatch(
    session.user.id,
    validated.data.source,
    validated.data.attempts,
    receivedAt,
  );
  let latestTimeZone: { timeZone: string; answeredAtMs: number } | null = null;

  for (let index = 0; index < validated.data.attempts.length; index += 1) {
    const attempt = validated.data.attempts[index];
    const result = results[index];
    if (
      attempt !== undefined &&
      result !== undefined &&
      (result.status === "stored" || result.status === "duplicate") &&
      attempt.timeZone !== null
    ) {
      const answeredAtMs = clampAnsweredAt(
        attempt.answeredAt,
        receivedAt,
      ).getTime();
      if (
        latestTimeZone === null ||
        answeredAtMs >= latestTimeZone.answeredAtMs
      ) {
        latestTimeZone = { timeZone: attempt.timeZone, answeredAtMs };
      }
    }
  }

  if (latestTimeZone !== null) {
    await getDb().user.update({
      where: { id: session.user.id },
      data: { timeZone: latestTimeZone.timeZone },
    });
  }

  return Response.json({ results }, { status: 200, headers: NO_STORE_HEADERS });
}

/** Handles `GET /api/progress`. */
export async function handleGetProgress(
  request: Request,
  deps: AttemptsRouteDependencies = {},
): Promise<Response> {
  if (deps.auth === undefined && !isAuthConfigured()) {
    return apiError(
      503,
      "auth_unavailable",
      "Accounts are not configured on this server.",
    );
  }

  const originError = checkOrigin(request, resolveSiteOrigin(deps.siteOrigin), {
    requireOrigin: false,
  });
  if (originError !== null) return originError;

  const auth = deps.auth ?? getAuth();
  const session = await getServerSession(request.headers, auth);
  if (session === null) {
    return apiError(401, "unauthorized", "Sign in required.");
  }

  const getDecision = (deps.getRateLimiter ?? progressRateLimiter).consume(
    session.user.id,
  );
  if (!getDecision.allowed) {
    return rateLimitResponse(getDecision.retryAfterSeconds);
  }

  const levels = await loadUserProgress(session.user.id);
  return Response.json({ levels }, { status: 200, headers: NO_STORE_HEADERS });
}
