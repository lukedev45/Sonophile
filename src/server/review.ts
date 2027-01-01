import "server-only";
import { randomInt } from "node:crypto";
import { z } from "zod";
import { type SkillId, SKILLS } from "@/exercises";
import { REVIEW_MIN_ITEMS, selectReviewQuestions } from "@/learning";
import { isValidTimeZone } from "@/progress";
import { MAX_SEED } from "@/theory";
import { getAuth, getServerSession } from "./auth";
import { getAuthEnv, isAuthConfigured } from "./env";
import { apiError, checkOrigin, NO_STORE_HEADERS } from "./http";
import { rateLimitResponse, reviewRateLimiter } from "./rate-limit";
import { loadUserLearningData, type SummaryRouteDependencies } from "./summary";

const skillIdSchema = z.enum(
  SKILLS.map((skill) => skill.id) as [SkillId, ...SkillId[]],
);

const seedParamSchema = z
  .string()
  .regex(/^\d+$/)
  .transform((raw) => Number(raw))
  .pipe(z.int().min(0).max(MAX_SEED));

function resolveSiteOrigin(explicit?: string): string {
  return explicit ?? new URL(getAuthEnv().BETTER_AUTH_URL).origin;
}

/**
 * Handles `GET /api/me/review?skillId=...&seed=...&timeZone=...`.
 * Computes the signed-in user's 10 weighted review questions from their
 * server-checked PostgreSQL history using the pure `selectReviewQuestions`.
 */
export async function handleGetMeReview(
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

  const decision = (deps.rateLimiter ?? reviewRateLimiter).consume(
    session.user.id,
  );
  if (!decision.allowed) {
    return rateLimitResponse(decision.retryAfterSeconds);
  }

  const url = new URL(request.url);
  const parsedSkill = skillIdSchema.safeParse(url.searchParams.get("skillId"));
  if (!parsedSkill.success) {
    return apiError(
      400,
      "invalid_request",
      "Query parameter skillId must be a known skill id.",
    );
  }

  const seedParam = url.searchParams.get("seed");
  let seed: number;
  if (seedParam === null) {
    seed = randomInt(0, MAX_SEED + 1);
  } else {
    const parsedSeed = seedParamSchema.safeParse(seedParam);
    if (!parsedSeed.success) {
      return apiError(
        400,
        "invalid_request",
        `Query parameter seed must be an integer between 0 and ${String(MAX_SEED)}.`,
      );
    }
    seed = parsedSeed.data;
  }

  const timeZoneParam = url.searchParams.get("timeZone");
  if (timeZoneParam !== null && !isValidTimeZone(timeZoneParam)) {
    return apiError(
      400,
      "invalid_request",
      "Query parameter timeZone must be a recognised IANA time zone.",
    );
  }

  const data = await loadUserLearningData(session.user.id, {
    ...(timeZoneParam !== null ? { timeZone: timeZoneParam } : {}),
    now: (deps.now ?? (() => new Date()))(),
  });
  if (data === null) {
    return apiError(401, "unauthorized", "Sign in required.");
  }

  const skillId = parsedSkill.data;
  const skillSummary = data.summary.skills[skillId];
  const itemsAnswered = skillSummary?.itemsAnsweredAllTime ?? 0;
  const reviewAvailable = skillSummary?.reviewAvailable ?? false;

  if (!reviewAvailable) {
    return Response.json(
      {
        skillId,
        reviewAvailable: false,
        itemsAnswered,
        itemsRequired: REVIEW_MIN_ITEMS,
        seed,
        questions: [],
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  }

  const questions = selectReviewQuestions({
    attempts: data.attempts,
    skillId,
    openLevelIds: skillSummary?.openLevelIds ?? [],
    reviewSeed: seed,
  });

  return Response.json(
    {
      skillId,
      reviewAvailable: true,
      itemsAnswered,
      itemsRequired: REVIEW_MIN_ITEMS,
      seed,
      questions,
    },
    { status: 200, headers: NO_STORE_HEADERS },
  );
}
