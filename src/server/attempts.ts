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

function isPrismaUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

async function ingestAttempt(
  userId: string,
  source: "live" | "import",
  attempt: Attempt,
  receivedAt: Date,
): Promise<AttemptResult> {
  const db = getDb();

  const existing = await db.attempt.findUnique({
    where: { id: attempt.id },
    select: { userId: true },
  });
  if (existing !== null) {
    if (existing.userId === userId) {
      return { id: attempt.id, status: "duplicate" };
    }
    // Never reveal that another user owns this UUID.
    return { id: attempt.id, status: "rejected", reason: "rejected" };
  }

  if (!hasSequentialPositions(attempt)) {
    return {
      id: attempt.id,
      status: "rejected",
      reason: "invalid_positions",
    };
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
    return {
      id: attempt.id,
      status: "rejected",
      reason: rechecked.reason,
    };
  }

  const answeredAt = clampAnsweredAt(attempt.answeredAt, receivedAt);
  const { question, marks, fullyCorrect } = rechecked;

  const itemsToCreate = marks.map((mark, index) => {
    const askedPosition =
      question.exercise === "melody"
        ? (question.items[index]?.position ?? null)
        : null;
    return {
      position: index,
      asked: mark.asked,
      askedPosition,
      given: mark.given,
      correct: mark.correct,
    };
  });

  try {
    await db.attempt.create({
      data: {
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
        items: {
          create: itemsToCreate,
        },
      },
    });
    return { id: attempt.id, status: "stored" };
  } catch (error) {
    if (isPrismaUniqueConstraintError(error)) {
      const winner = await db.attempt.findUnique({
        where: { id: attempt.id },
        select: { userId: true },
      });
      if (winner?.userId === userId) {
        return { id: attempt.id, status: "duplicate" };
      }
      return { id: attempt.id, status: "rejected", reason: "rejected" };
    }
    throw error;
  }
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
  const results: AttemptResult[] = [];
  let latestTimeZone: { timeZone: string; answeredAtMs: number } | null = null;

  for (const attempt of validated.data.attempts) {
    const result = await ingestAttempt(
      session.user.id,
      validated.data.source,
      attempt,
      receivedAt,
    );
    results.push(result);
    if (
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

  const levels = await loadUserProgress(session.user.id);
  return Response.json({ levels }, { status: 200, headers: NO_STORE_HEADERS });
}
