import { type Level, SESSION_LENGTH } from "@/exercises";
import { elementAt } from "@/theory";
import { PASS_SCORE_PERCENT, REVIEW_SESSION_LENGTH } from "./constants";
import type { LocalDate } from "./local-date";
import type { LearningAttempt, SessionKind } from "./types";

export type FinishedSession = Readonly<{
  sessionId: string;
  kind: SessionKind;
  /** Level id for level sessions; null for multi-level review sessions. */
  levelId: string | null;
  score: number;
  passed: boolean;
  completedOn: LocalDate;
  completedAtMs: number;
}>;

export type LevelSessionTotals = Readonly<{
  sessionsFinished: number;
  bestSessionScore: number | null;
  passed: boolean;
}>;

export type ExtractedSessions = Readonly<{
  finishedSessions: readonly FinishedSession[];
  /** First local date each passed level was passed, keyed by levelId. */
  firstPassedOn: ReadonlyMap<string, LocalDate>;
  levelTotals: ReadonlyMap<string, LevelSessionTotals>;
}>;

type SessionGroup = {
  sessionId: string;
  kind: SessionKind;
  levelId: string | null;
  requiredLength: number;
  attempts: LearningAttempt[];
};

/**
 * Extracts all finished sessions from chronologically sorted attempts.
 *
 * Level sessions finish once they hold `level.sessionLength` attempts at that
 * level; review sessions finish once they hold `REVIEW_SESSION_LENGTH` attempts
 * sharing the review `sessionId` across the skill. Locking a finished session's
 * score and completion day to its first `requiredLength` attempts ensures
 * appending later attempts can never un-pass a level or lower XP.
 */
export function extractFinishedSessions(
  orderedAttempts: readonly LearningAttempt[],
  levelMap: ReadonlyMap<string, Level>,
): ExtractedSessions {
  const groups = new Map<string, SessionGroup>();

  for (const attempt of orderedAttempts) {
    if (attempt.sessionId === null) continue;
    const isLevel = attempt.sessionKind === "level";
    const key = isLevel
      ? `level:${attempt.levelId}:${attempt.sessionId}`
      : `review:${attempt.sessionId}`;
    let group = groups.get(key);
    if (group === undefined) {
      group = {
        sessionId: attempt.sessionId,
        kind: attempt.sessionKind,
        levelId: isLevel ? attempt.levelId : null,
        requiredLength: isLevel
          ? (levelMap.get(attempt.levelId)?.sessionLength ?? SESSION_LENGTH)
          : REVIEW_SESSION_LENGTH,
        attempts: [],
      };
      groups.set(key, group);
    }
    group.attempts.push(attempt);
  }

  const finished: FinishedSession[] = [];
  for (const group of groups.values()) {
    if (group.attempts.length < group.requiredLength) continue;
    const counted = group.attempts.slice(0, group.requiredLength);
    let itemsTotal = 0;
    let itemsCorrect = 0;
    for (const attempt of counted) {
      itemsTotal += attempt.items.length;
      for (const item of attempt.items) {
        if (item.correct) itemsCorrect += 1;
      }
    }
    const score =
      itemsTotal === 0 ? 0 : Math.round((100 * itemsCorrect) / itemsTotal);
    const lastAttempt = elementAt(counted, counted.length - 1);
    const passed = group.kind === "level" && score >= PASS_SCORE_PERCENT;
    finished.push({
      sessionId: group.sessionId,
      kind: group.kind,
      levelId: group.levelId,
      score,
      passed,
      completedOn: lastAttempt.localDate,
      completedAtMs: lastAttempt.answeredAtMs,
    });
  }

  // Chronological order of completion decides which day earned each level's
  // one-time first-pass XP bonus.
  finished.sort((a, b) => a.completedAtMs - b.completedAtMs);

  const firstPassedOn = new Map<string, LocalDate>();
  const levelAccumulators = new Map<
    string,
    {
      sessionsFinished: number;
      bestSessionScore: number | null;
      passed: boolean;
    }
  >();

  for (const session of finished) {
    if (session.levelId === null) continue;
    const existing = levelAccumulators.get(session.levelId) ?? {
      sessionsFinished: 0,
      bestSessionScore: null,
      passed: false,
    };
    existing.sessionsFinished += 1;
    if (
      existing.bestSessionScore === null ||
      session.score > existing.bestSessionScore
    ) {
      existing.bestSessionScore = session.score;
    }
    if (session.passed) {
      existing.passed = true;
      if (!firstPassedOn.has(session.levelId)) {
        firstPassedOn.set(session.levelId, session.completedOn);
      }
    }
    levelAccumulators.set(session.levelId, existing);
  }

  return {
    finishedSessions: finished,
    firstPassedOn,
    levelTotals: levelAccumulators,
  };
}
