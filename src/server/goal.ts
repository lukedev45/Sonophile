import "server-only";
import { z } from "zod";
import { type DailyGoal, DEFAULT_DAILY_GOAL } from "@/learning";
import { dailyGoalSchema, timeZoneSchema } from "@/progress";
import { getAuth, getServerSession } from "./auth";
import { getDb } from "./db";
import { getAuthEnv, isAuthConfigured } from "./env";
import {
  apiError,
  checkJsonContentType,
  checkOrigin,
  NO_STORE_HEADERS,
  readJsonBodyWithLimit,
} from "./http";
import { goalRateLimiter, rateLimitResponse } from "./rate-limit";
import { loadUserSummary, type SummaryRouteDependencies } from "./summary";

const putGoalRequestSchema = z.strictObject({
  dailyGoal: dailyGoalSchema,
  timeZone: timeZoneSchema.optional(),
});

function resolveSiteOrigin(explicit?: string): string {
  return explicit ?? new URL(getAuthEnv().BETTER_AUTH_URL).origin;
}

/** Reads the signed-in user's stored daily goal for `/account` SSR. */
export async function getUserDailyGoal(userId: string): Promise<DailyGoal> {
  const user = await getDb().user.findUnique({
    where: { id: userId },
    select: { dailyGoal: true },
  });
  const parsed = dailyGoalSchema.safeParse(user?.dailyGoal);
  return parsed.success ? parsed.data : DEFAULT_DAILY_GOAL;
}

/** Handles `PUT /api/me/goal`. */
export async function handlePutMeGoal(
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

  const decision = (deps.rateLimiter ?? goalRateLimiter).consume(
    session.user.id,
  );
  if (!decision.allowed) {
    return rateLimitResponse(decision.retryAfterSeconds);
  }

  const parsedBody = await readJsonBodyWithLimit(request);
  if (!parsedBody.ok) return parsedBody.response;

  const validated = putGoalRequestSchema.safeParse(parsedBody.data);
  if (!validated.success) {
    return apiError(
      400,
      "invalid_request",
      "Request must specify dailyGoal (1, 2 or 3) and an optional recognised IANA timeZone.",
    );
  }

  await getDb().user.update({
    where: { id: session.user.id },
    data: {
      dailyGoal: validated.data.dailyGoal,
      ...(validated.data.timeZone !== undefined
        ? { timeZone: validated.data.timeZone }
        : {}),
    },
  });

  const payload = await loadUserSummary(session.user.id, {
    ...(validated.data.timeZone !== undefined
      ? { timeZone: validated.data.timeZone }
      : {}),
    now: (deps.now ?? (() => new Date()))(),
  });
  if (payload === null) {
    return apiError(401, "unauthorized", "Sign in required.");
  }

  return Response.json(payload, { status: 200, headers: NO_STORE_HEADERS });
}
