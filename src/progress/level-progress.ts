import { z } from "zod";
import { SESSION_LENGTH } from "@/exercises";

/** Minimal item shape needed to compute per-level progress. */
export type ProgressAttemptItem = Readonly<{
  correct: boolean;
}>;

/**
 * Neutral attempt shape shared by browser guest attempts and PostgreSQL rows so
 * `GET /api/progress` and `/practice` always produce identical numbers.
 */
export type ProgressAttempt = Readonly<{
  levelId: string;
  sessionId: string | null;
  answeredAt: string;
  items: readonly ProgressAttemptItem[];
}>;

export const levelProgressSchema = z.strictObject({
  questionsAnswered: z.int().min(0),
  sessionsFinished: z.int().min(0),
  bestSessionScore: z.int().min(0).max(100).nullable(),
  lastPractisedAt: z.iso.datetime().nullable(),
});

export const progressResponseSchema = z.strictObject({
  levels: z.record(z.string(), levelProgressSchema),
});

export type LevelProgress = Readonly<z.infer<typeof levelProgressSchema>>;

export type ProgressByLevel = Readonly<Record<string, LevelProgress>>;

type SessionTotals = {
  attempts: number;
  itemsTotal: number;
  itemsCorrect: number;
};

type LevelAccumulator = {
  questionsAnswered: number;
  lastPractisedAt: string;
  lastPractisedMs: number;
  sessions: Map<string, SessionTotals>;
};

/**
 * Computes per-level progress from a list of attempts. A session is finished
 * once it holds at least `SESSION_LENGTH` (10) attempts at that level; its
 * score matches `summarizeSession` (`Math.round(100 * correct / total)`).
 */
export function computeLevelProgress(
  attempts: readonly ProgressAttempt[],
): ProgressByLevel {
  const byLevel = new Map<string, LevelAccumulator>();

  for (const attempt of attempts) {
    const answeredMs = Date.parse(attempt.answeredAt);
    let acc = byLevel.get(attempt.levelId);
    if (acc === undefined) {
      acc = {
        questionsAnswered: 0,
        lastPractisedAt: attempt.answeredAt,
        lastPractisedMs: answeredMs,
        sessions: new Map(),
      };
      byLevel.set(attempt.levelId, acc);
    }

    acc.questionsAnswered += 1;
    if (answeredMs > acc.lastPractisedMs) {
      acc.lastPractisedMs = answeredMs;
      acc.lastPractisedAt = attempt.answeredAt;
    }

    if (attempt.sessionId !== null) {
      let session = acc.sessions.get(attempt.sessionId);
      if (session === undefined) {
        session = { attempts: 0, itemsTotal: 0, itemsCorrect: 0 };
        acc.sessions.set(attempt.sessionId, session);
      }
      session.attempts += 1;
      session.itemsTotal += attempt.items.length;
      for (const item of attempt.items) {
        if (item.correct) session.itemsCorrect += 1;
      }
    }
  }

  const levels: Record<string, LevelProgress> = {};
  for (const [levelId, acc] of byLevel.entries()) {
    let sessionsFinished = 0;
    let bestSessionScore: number | null = null;

    for (const session of acc.sessions.values()) {
      if (session.attempts < SESSION_LENGTH) continue;
      sessionsFinished += 1;
      const score =
        session.itemsTotal === 0
          ? 0
          : Math.round((100 * session.itemsCorrect) / session.itemsTotal);
      if (bestSessionScore === null || score > bestSessionScore) {
        bestSessionScore = score;
      }
    }

    levels[levelId] = {
      questionsAnswered: acc.questionsAnswered,
      sessionsFinished,
      bestSessionScore,
      lastPractisedAt: acc.lastPractisedAt,
    };
  }

  return levels;
}
