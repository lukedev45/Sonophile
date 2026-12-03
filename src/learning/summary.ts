import { type Level, type Skill, SKILLS } from "@/exercises";
import { elementAt } from "@/theory";
import {
  ACCURACY_WINDOW_DAYS,
  DEFAULT_DAILY_GOAL,
  REVIEW_MIN_ITEMS,
  XP_FIRST_LEVEL_PASS,
  XP_PER_CORRECT_ITEM,
  XP_PER_FINISHED_SESSION,
} from "./constants";
import { parseLocalDate } from "./local-date";
import { extractFinishedSessions } from "./sessions";
import {
  computeAccuracy,
  computeTopMixUps,
  computeWeeklyAccuracy,
  skillVocabulary,
} from "./stats";
import { computeStreaks } from "./streaks";
import type {
  LearningAttempt,
  LearningAttemptItem,
  LearningSummary,
  LearningSummaryInput,
  LevelStatus,
  LevelSummary,
  SessionOutcome,
  SessionOutcomeInput,
  SkillSummary,
} from "./types";

type MutableAccuracy = {
  questionsAllTime: number;
  questions30d: number;
  itemsCorrectAllTime: number;
  itemsTotalAllTime: number;
  itemsCorrect30d: number;
  itemsTotal30d: number;
};

type SkillState = {
  skill: Skill;
  accuracy: MutableAccuracy;
  items: LearningAttemptItem[];
  levels: LevelState[];
};

type LevelState = {
  level: Level;
  accuracy: MutableAccuracy;
  skillState: SkillState;
};

function emptyAccuracy(): MutableAccuracy {
  return {
    questionsAllTime: 0,
    questions30d: 0,
    itemsCorrectAllTime: 0,
    itemsTotalAllTime: 0,
    itemsCorrect30d: 0,
    itemsTotal30d: 0,
  };
}

function recordAccuracy(
  acc: MutableAccuracy,
  attempt: LearningAttempt,
  in30dWindow: boolean,
): void {
  const total = attempt.items.length;
  let correct = 0;
  for (const item of attempt.items) {
    if (item.correct) correct += 1;
  }
  acc.questionsAllTime += 1;
  acc.itemsTotalAllTime += total;
  acc.itemsCorrectAllTime += correct;
  if (in30dWindow) {
    acc.questions30d += 1;
    acc.itemsTotal30d += total;
    acc.itemsCorrect30d += correct;
  }
}

function orderAttempts(
  attempts: readonly LearningAttempt[],
): readonly LearningAttempt[] {
  return attempts
    .map((attempt, index) => ({ attempt, index }))
    .sort(
      (a, b) =>
        a.attempt.answeredAtMs - b.attempt.answeredAtMs || a.index - b.index,
    )
    .map((entry) => entry.attempt);
}

/**
 * Derives unlocks, Continue target, XP, streaks, daily goal, per-level and
 * per-skill stats, mix-ups, review readiness, and the 8-week accuracy strip
 * purely from a person's attempts.
 */
export function summarizeLearning({
  attempts,
  skills = SKILLS,
  today,
  dailyGoal = DEFAULT_DAILY_GOAL,
}: LearningSummaryInput): LearningSummary {
  const todayDay = parseLocalDate(today).dayNumber;
  const ordered = orderAttempts(attempts);

  const levelMap = new Map<string, Level>();
  const levelStates = new Map<string, LevelState>();
  const skillStates: SkillState[] = [];

  for (const skill of skills) {
    const skillState: SkillState = {
      skill,
      accuracy: emptyAccuracy(),
      items: [],
      levels: [],
    };
    for (const level of skill.levels) {
      const levelState: LevelState = {
        level,
        accuracy: emptyAccuracy(),
        skillState,
      };
      levelMap.set(level.id, level);
      levelStates.set(level.id, levelState);
      skillState.levels.push(levelState);
    }
    skillStates.push(skillState);
  }

  let itemXpTotal = 0;
  let itemXpToday = 0;
  let mostRecentSkillId: string | null = null;

  for (const attempt of ordered) {
    const attemptDay = parseLocalDate(attempt.localDate).dayNumber;
    const delta = todayDay - attemptDay;
    const in30dWindow = delta >= 0 && delta < ACCURACY_WINDOW_DAYS;

    let rightCount = 0;
    for (const item of attempt.items) {
      if (item.correct) rightCount += 1;
    }
    const earned = rightCount * XP_PER_CORRECT_ITEM;
    itemXpTotal += earned;
    if (attempt.localDate === today) {
      itemXpToday += earned;
    }

    const levelState = levelStates.get(attempt.levelId);
    if (levelState === undefined) continue;

    mostRecentSkillId = levelState.level.skillId;
    recordAccuracy(levelState.accuracy, attempt, in30dWindow);
    recordAccuracy(levelState.skillState.accuracy, attempt, in30dWindow);
    levelState.skillState.items.push(...attempt.items);
  }

  const { finishedSessions, firstPassedOn, levelTotals } =
    extractFinishedSessions(ordered, levelMap);

  const streakDays = new Set<string>();
  let sessionsToday = 0;
  for (const session of finishedSessions) {
    streakDays.add(session.completedOn);
    if (session.completedOn === today) {
      sessionsToday += 1;
    }
  }

  const { currentStreak, longestStreak } = computeStreaks(streakDays, today);

  const sessionXpTotal = finishedSessions.length * XP_PER_FINISHED_SESSION;
  const sessionXpToday = sessionsToday * XP_PER_FINISHED_SESSION;

  let firstPassXpToday = 0;
  for (const passedOn of firstPassedOn.values()) {
    if (passedOn === today) {
      firstPassXpToday += XP_FIRST_LEVEL_PASS;
    }
  }
  const firstPassXpTotal = firstPassedOn.size * XP_FIRST_LEVEL_PASS;

  const levelsRecord: Record<string, LevelSummary> = {};
  const skillsRecord: Record<string, SkillSummary> = {};
  const continueBySkill = new Map<string, string>();

  for (const skillState of skillStates) {
    const { skill } = skillState;
    const openLevelIds: string[] = [];
    let passedCount = 0;
    let previousPassed = true;
    let firstOpenUnpassedId: string | null = null;

    for (let index = 0; index < skillState.levels.length; index += 1) {
      const { level, accuracy } = elementAt(skillState.levels, index);
      const totals = levelTotals.get(level.id);
      const passed = totals?.passed ?? false;
      const open = index === 0 || previousPassed;
      const status: LevelStatus = passed ? "passed" : open ? "open" : "locked";
      if (status !== "locked") {
        openLevelIds.push(level.id);
      }
      if (passed) {
        passedCount += 1;
      } else if (open && firstOpenUnpassedId === null) {
        firstOpenUnpassedId = level.id;
      }

      levelsRecord[level.id] = {
        levelId: level.id,
        skillId: skill.id,
        status,
        open,
        passed,
        questionsAnswered: accuracy.questionsAllTime,
        questionsAnswered30d: accuracy.questions30d,
        sessionsFinished: totals?.sessionsFinished ?? 0,
        bestSessionScore: totals?.bestSessionScore ?? null,
        accuracy30d: computeAccuracy(
          accuracy.itemsCorrect30d,
          accuracy.itemsTotal30d,
        ),
        accuracyAllTime: computeAccuracy(
          accuracy.itemsCorrectAllTime,
          accuracy.itemsTotalAllTime,
        ),
      };

      previousPassed = passed;
    }

    if (skill.levels.length > 0) {
      continueBySkill.set(
        skill.id,
        firstOpenUnpassedId ??
          elementAt(skill.levels, skill.levels.length - 1).id,
      );
    }

    const sklAcc = skillState.accuracy;
    skillsRecord[skill.id] = {
      skillId: skill.id,
      openLevelIds,
      passedCount,
      totalLevels: skill.levels.length,
      itemsAnsweredAllTime: sklAcc.itemsTotalAllTime,
      questionsAnswered30d: sklAcc.questions30d,
      questionsAnsweredAllTime: sklAcc.questionsAllTime,
      accuracy30d: computeAccuracy(
        sklAcc.itemsCorrect30d,
        sklAcc.itemsTotal30d,
      ),
      accuracyAllTime: computeAccuracy(
        sklAcc.itemsCorrectAllTime,
        sklAcc.itemsTotalAllTime,
      ),
      topMixUps: computeTopMixUps(skillState.items, skillVocabulary(skill)),
      reviewAvailable: sklAcc.itemsTotalAllTime >= REVIEW_MIN_ITEMS,
    };
  }

  const defaultSkillId = skills[0]?.id;
  const continueLevelId =
    (mostRecentSkillId !== null
      ? continueBySkill.get(mostRecentSkillId)
      : undefined) ??
    (defaultSkillId !== undefined
      ? continueBySkill.get(defaultSkillId)
      : undefined) ??
    "";

  return {
    totalAttempts: ordered.length,
    totalXp: itemXpTotal + sessionXpTotal + firstPassXpTotal,
    xpToday: itemXpToday + sessionXpToday + firstPassXpToday,
    currentStreak,
    longestStreak,
    dailyGoal: {
      target: dailyGoal,
      sessionsToday,
      met: sessionsToday >= dailyGoal,
    },
    continueLevelId,
    levels: levelsRecord,
    skills: skillsRecord,
    weeklyAccuracy: computeWeeklyAccuracy(ordered, today),
  };
}

/**
 * Computes the exact XP breakdown, first-pass flag and once-per-day streak flag
 * contributed by `sessionId`. Because it compares `summarizeLearning` with and
 * without `sessionId`, `totalXp` always equals the exact change in total XP.
 */
export function summarizeSessionOutcome({
  attempts,
  sessionId,
  skills = SKILLS,
  today,
  dailyGoal = DEFAULT_DAILY_GOAL,
}: SessionOutcomeInput): SessionOutcome {
  const beforeAttempts = attempts.filter(
    (attempt) => attempt.sessionId !== sessionId,
  );
  const sessionAttempts = attempts.filter(
    (attempt) => attempt.sessionId === sessionId,
  );

  const before = summarizeLearning({
    attempts: beforeAttempts,
    skills,
    today,
    dailyGoal,
  });
  const after = summarizeLearning({
    attempts,
    skills,
    today,
    dailyGoal,
  });

  const levelMap = new Map<string, Level>(
    skills.flatMap((skill) => skill.levels.map((level) => [level.id, level])),
  );
  const beforeSessions = extractFinishedSessions(
    orderAttempts(beforeAttempts),
    levelMap,
  );
  const afterSessions = extractFinishedSessions(
    orderAttempts(attempts),
    levelMap,
  );

  let itemXp = 0;
  for (const attempt of sessionAttempts) {
    for (const item of attempt.items) {
      if (item.correct) itemXp += XP_PER_CORRECT_ITEM;
    }
  }

  const finishedDelta =
    afterSessions.finishedSessions.length -
    beforeSessions.finishedSessions.length;
  const firstPassDelta =
    afterSessions.firstPassedOn.size - beforeSessions.firstPassedOn.size;

  const sessionXp = finishedDelta * XP_PER_FINISHED_SESSION;
  const firstPassXp = firstPassDelta * XP_FIRST_LEVEL_PASS;
  const totalXp = after.totalXp - before.totalXp;

  return {
    sessionId,
    sessionKind: sessionAttempts[0]?.sessionKind ?? "level",
    finished: finishedDelta > 0,
    itemXp,
    sessionXp,
    firstPassXp,
    totalXp,
    newlyPassed: firstPassDelta > 0,
    countedStreakDay:
      before.dailyGoal.sessionsToday === 0 &&
      after.dailyGoal.sessionsToday >= 1,
    currentStreak: after.currentStreak,
    dailyGoal: after.dailyGoal,
  };
}
