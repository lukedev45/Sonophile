import "server-only";
import { z } from "zod";
import type { ExerciseKind } from "@/exercises";
import {
  type DailyGoal,
  DEFAULT_DAILY_GOAL,
  type LearningAttempt,
  type LearningSummary,
  type SessionKind,
  type SessionOutcome,
  summarizeLearning,
  summarizeSessionOutcome,
} from "@/learning";
import { dailyGoalSchema, isValidTimeZone, localDateFor } from "@/progress";
import { getAuth, getServerSession, type SonophileAuth } from "./auth";
import { getDb } from "./db";
import { getAuthEnv, isAuthConfigured } from "./env";
import { apiError, checkOrigin, NO_STORE_HEADERS } from "./http";
import {
  type RateLimiter,
  rateLimitResponse,
  summaryRateLimiter,
} from "./rate-limit";

const uuidV4Schema = z.uuidv4();

export type SummaryRouteDependencies = Readonly<{
  auth?: SonophileAuth;
  siteOrigin?: string;
  now?: () => Date;
  rateLimiter?: RateLimiter;
}>;

export type UserSummaryPayload = Readonly<{
  summary: LearningSummary;
  sessionOutcome?: SessionOutcome;
}>;

export type UserLearningData = Readonly<{
  attempts: readonly LearningAttempt[];
  today: string;
  dailyGoal: DailyGoal;
  summary: LearningSummary;
}>;

function normalizeDailyGoal(value: number): DailyGoal {
  const parsed = dailyGoalSchema.safeParse(value);
  return parsed.success ? parsed.data : DEFAULT_DAILY_GOAL;
}

function normalizeExercise(value: string): ExerciseKind {
  return value === "harmony" ? "harmony" : "melody";
}

function normalizeSessionKind(value: string): SessionKind {
  return value === "review" ? "review" : "level";
}

/**
 * Loads a signed-in user's server-checked attempts, daily goal and time zone
 * from PostgreSQL and computes their Phase 5 `LearningSummary`. Shared by
 * `GET /api/me/summary` and `GET /api/me/review`.
 */
export async function loadUserLearningData(
  userId: string,
  options: Readonly<{
    timeZone?: string;
    now?: Date;
  }> = {},
): Promise<UserLearningData | null> {
  const db = getDb();
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { dailyGoal: true, timeZone: true },
  });
  if (user === null) return null;

  const fallbackZone =
    options.timeZone ??
    (user.timeZone !== null && isValidTimeZone(user.timeZone)
      ? user.timeZone
      : "UTC");
  const today = localDateFor(options.now ?? new Date(), fallbackZone);
  const dailyGoal = normalizeDailyGoal(user.dailyGoal);

  const rows = await db.attempt.findMany({
    where: { userId },
    orderBy: [{ answeredAt: "asc" }, { id: "asc" }],
    select: {
      exercise: true,
      levelId: true,
      sessionId: true,
      sessionKind: true,
      answeredAt: true,
      timeZone: true,
      items: {
        orderBy: { position: "asc" },
        select: {
          asked: true,
          given: true,
          correct: true,
        },
      },
    },
  });

  const attempts: LearningAttempt[] = rows.map((row) => {
    const attemptZone =
      row.timeZone !== null && isValidTimeZone(row.timeZone)
        ? row.timeZone
        : fallbackZone;
    return {
      exercise: normalizeExercise(row.exercise),
      levelId: row.levelId,
      sessionId: row.sessionId,
      sessionKind: normalizeSessionKind(row.sessionKind),
      localDate: localDateFor(row.answeredAt, attemptZone),
      answeredAtMs: row.answeredAt.getTime(),
      items: row.items,
    };
  });

  const summary = summarizeLearning({
    attempts,
    today,
    dailyGoal,
  });

  return { attempts, today, dailyGoal, summary };
}

/**
 * Loads a signed-in user's server-checked attempts, daily goal and time zone
 * from PostgreSQL and computes their Phase 5 `LearningSummary` (plus optional
 * `SessionOutcome` for `sessionId`) using the pure `src/learning/` module.
 */
export async function loadUserSummary(
  userId: string,
  options: Readonly<{
    timeZone?: string;
    sessionId?: string;
    now?: Date;
  }> = {},
): Promise<UserSummaryPayload | null> {
  const data = await loadUserLearningData(userId, options);
  if (data === null) return null;

  if (options.sessionId === undefined) {
    return { summary: data.summary };
  }

  const sessionOutcome = summarizeSessionOutcome({
    attempts: data.attempts,
    sessionId: options.sessionId,
    today: data.today,
    dailyGoal: data.dailyGoal,
  });

  return { summary: data.summary, sessionOutcome };
}

function resolveSiteOrigin(explicit?: string): string {
  return explicit ?? new URL(getAuthEnv().BETTER_AUTH_URL).origin;
}

/** Handles `GET /api/me/summary`. */
export async function handleGetMeSummary(
  request: Request,
  deps: SummaryRouteDependencies = {},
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

  const decision = (deps.rateLimiter ?? summaryRateLimiter).consume(
    session.user.id,
  );
  if (!decision.allowed) {
    return rateLimitResponse(decision.retryAfterSeconds);
  }

  const url = new URL(request.url);
  const timeZoneParam = url.searchParams.get("timeZone");
  if (timeZoneParam !== null && !isValidTimeZone(timeZoneParam)) {
    return apiError(
      400,
      "invalid_request",
      "Query parameter timeZone must be a recognised IANA time zone.",
    );
  }

  const sessionIdParam = url.searchParams.get("sessionId");
  if (
    sessionIdParam !== null &&
    !uuidV4Schema.safeParse(sessionIdParam).success
  ) {
    return apiError(
      400,
      "invalid_request",
      "Query parameter sessionId must be a valid UUID v4.",
    );
  }

  const payload = await loadUserSummary(session.user.id, {
    ...(timeZoneParam !== null ? { timeZone: timeZoneParam } : {}),
    ...(sessionIdParam !== null ? { sessionId: sessionIdParam } : {}),
    now: (deps.now ?? (() => new Date()))(),
  });
  if (payload === null) {
    return apiError(401, "unauthorized", "Sign in required.");
  }

  return Response.json(payload, { status: 200, headers: NO_STORE_HEADERS });
}
