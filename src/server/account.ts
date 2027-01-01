import "server-only";
import { z } from "zod";
import { getAuth, getServerSession, type SonophileAuth } from "./auth";
import { getDb } from "./db";
import { getAuthEnv, isAuthConfigured } from "./env";
import {
  apiError,
  checkJsonContentType,
  checkOrigin,
  NO_STORE_HEADERS,
  readJsonBodyWithLimit,
} from "./http";
import {
  accountDeleteRateLimiter,
  accountExportRateLimiter,
  type RateLimiter,
  rateLimitResponse,
} from "./rate-limit";

const deleteAccountSchema = z.strictObject({
  confirmation: z.literal("DELETE"),
});

export type AccountRouteDependencies = Readonly<{
  auth?: SonophileAuth;
  siteOrigin?: string;
  exportRateLimiter?: RateLimiter;
  deleteRateLimiter?: RateLimiter;
}>;

function resolveSiteOrigin(explicit?: string): string {
  return explicit ?? new URL(getAuthEnv().BETTER_AUTH_URL).origin;
}

function expiredSessionCookieHeaders(siteOrigin: string): string[] {
  const secure = siteOrigin.startsWith("https://");
  const attributes = `Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? "; Secure" : ""}`;
  return [
    `better-auth.session_token=; ${attributes}`,
    `__Secure-better-auth.session_token=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Secure`,
  ];
}

/**
 * Exports all personal and practice data stored for a single user as plain JSON.
 * Strictly scoped by `userId` and excludes internal secrets/tokens and `image`.
 */
export async function exportUserData(userId: string) {
  const db = getDb();
  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      emailVerified: true,
      dailyGoal: true,
      timeZone: true,
      createdAt: true,
    },
  });

  if (user === null) return null;

  const attempts = await db.attempt.findMany({
    where: { userId },
    orderBy: [{ answeredAt: "asc" }, { id: "asc" }],
    include: {
      items: {
        orderBy: { position: "asc" },
      },
    },
  });

  return {
    exportedAt: new Date().toISOString(),
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
      dailyGoal: user.dailyGoal,
      timeZone: user.timeZone,
      createdAt: user.createdAt.toISOString(),
    },
    attempts: attempts.map((attempt) => ({
      id: attempt.id,
      sessionId: attempt.sessionId,
      sessionKind: attempt.sessionKind,
      exercise: attempt.exercise,
      levelId: attempt.levelId,
      seed: attempt.seed,
      generatorVersion: attempt.generatorVersion,
      key: attempt.key,
      instrument: attempt.instrument,
      fullyCorrect: attempt.fullyCorrect,
      responseTimeMs: attempt.responseTimeMs,
      cadenceReplays: attempt.cadenceReplays,
      questionReplays: attempt.questionReplays,
      answeredAt: attempt.answeredAt.toISOString(),
      timeZone: attempt.timeZone,
      receivedAt: attempt.receivedAt.toISOString(),
      source: attempt.source,
      items: attempt.items.map((item) => ({
        position: item.position,
        asked: item.asked,
        askedPosition: item.askedPosition,
        given: item.given,
        correct: item.correct,
      })),
    })),
  };
}

/**
 * Deletes the user and all associated sessions, linked OAuth accounts,
 * verification tokens, attempts and attempt_items in a single transaction.
 */
export async function deleteUserAccount(userId: string): Promise<boolean> {
  const db = getDb();
  return db.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true },
    });
    if (user === null) return false;

    // Clear any lingering magic-link verification tokens referencing this exact
    // email (quoted as JSON so deleting a@x.com never touches ba@x.com).
    await tx.verification.deleteMany({
      where: {
        OR: [
          { identifier: user.email },
          { value: { contains: `"email":${JSON.stringify(user.email)}` } },
        ],
      },
    });

    // ON DELETE CASCADE removes session, account, attempts and attempt_items.
    await tx.user.delete({ where: { id: user.id } });
    return true;
  });
}

/** Handles `GET /api/account/export`. */
export async function handleExportAccount(
  request: Request,
  deps: AccountRouteDependencies = {},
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

  const exportDecision = (
    deps.exportRateLimiter ?? accountExportRateLimiter
  ).consume(session.user.id);
  if (!exportDecision.allowed) {
    return rateLimitResponse(exportDecision.retryAfterSeconds);
  }

  const payload = await exportUserData(session.user.id);
  if (payload === null) {
    return apiError(401, "unauthorized", "Sign in required.");
  }

  return new Response(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      ...NO_STORE_HEADERS,
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="sonophile-data.json"',
    },
  });
}

/** Handles `DELETE /api/account`. */
export async function handleDeleteAccount(
  request: Request,
  deps: AccountRouteDependencies = {},
): Promise<Response> {
  if (deps.auth === undefined && !isAuthConfigured()) {
    return apiError(
      503,
      "auth_unavailable",
      "Accounts are not configured on this server.",
    );
  }

  const siteOrigin = resolveSiteOrigin(deps.siteOrigin);
  const originError = checkOrigin(request, siteOrigin, {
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

  const deleteDecision = (
    deps.deleteRateLimiter ?? accountDeleteRateLimiter
  ).consume(session.user.id);
  if (!deleteDecision.allowed) {
    return rateLimitResponse(deleteDecision.retryAfterSeconds);
  }

  const parsedBody = await readJsonBodyWithLimit(request);
  if (!parsedBody.ok) return parsedBody.response;

  const validated = deleteAccountSchema.safeParse(parsedBody.data);
  if (!validated.success) {
    return apiError(
      400,
      "invalid_request",
      'Confirmation must be { "confirmation": "DELETE" }.',
    );
  }

  await deleteUserAccount(session.user.id);

  const headers = new Headers(NO_STORE_HEADERS);
  headers.set("Content-Type", "application/json; charset=utf-8");
  for (const cookie of expiredSessionCookieHeaders(siteOrigin)) {
    headers.append("Set-Cookie", cookie);
  }

  return new Response(JSON.stringify({ deleted: true }), {
    status: 200,
    headers,
  });
}
