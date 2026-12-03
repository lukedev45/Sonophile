import {
  chordAnswers,
  type Confusion,
  degreeAnswers,
  type Skill,
} from "@/exercises";
import { elementAt } from "@/theory";
import {
  DAYS_PER_WEEK,
  MIXUP_WINDOW_ITEMS,
  TOP_MIXUPS_LIMIT,
  WEEKLY_STRIP_WEEKS,
} from "./constants";
import { civilFromDays, type LocalDate, parseLocalDate } from "./local-date";
import type {
  AccuracyStats,
  LearningAttempt,
  LearningAttemptItem,
  WeeklyAccuracyBucket,
} from "./types";

/** Rounded item accuracy percentage (halves up), or null when no items exist. */
export function computeAccuracy(
  itemsCorrect: number,
  itemsTotal: number,
): AccuracyStats {
  return {
    itemsCorrect,
    itemsTotal,
    percent:
      itemsTotal === 0 ? null : Math.round((100 * itemsCorrect) / itemsTotal),
  };
}

/**
 * Canonical answer vocabulary for a skill, used to break mix-up ties in musical
 * order (e.g. I, ii, iii, IV, V, vi rather than ASCII alphabetical).
 */
export function skillVocabulary(skill: Skill): readonly string[] {
  const chords: string[] = [];
  for (const level of skill.levels) {
    switch (level.exercise) {
      case "melody":
        return degreeAnswers(level.mode);
      case "harmony":
        chords.push(...level.progression.chords);
        break;
    }
  }
  return chordAnswers(chords);
}

function compareAnswers(
  a: string,
  b: string,
  order: ReadonlyMap<string, number>,
): number {
  const rankA = order.get(a);
  const rankB = order.get(b);
  if (rankA !== undefined && rankB !== undefined) return rankA - rankB;
  if (rankA !== undefined) return -1;
  if (rankB !== undefined) return 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Most frequent wrong `(asked, given)` pairs over the skill's last
 * `MIXUP_WINDOW_ITEMS` (300) items, ties broken in canonical vocabulary order.
 */
export function computeTopMixUps(
  skillItems: readonly LearningAttemptItem[],
  vocabulary: readonly string[],
  limit: number = TOP_MIXUPS_LIMIT,
): readonly Confusion<string>[] {
  const recent = skillItems.slice(-MIXUP_WINDOW_ITEMS);
  const counts = new Map<string, Confusion<string>>();

  for (const { asked, given, correct } of recent) {
    if (correct) continue;
    const key = JSON.stringify([asked, given]);
    const existing = counts.get(key);
    counts.set(key, { asked, given, count: (existing?.count ?? 0) + 1 });
  }

  const order = new Map<string, number>(
    vocabulary.map((answer, index) => [answer, index]),
  );

  return [...counts.values()]
    .sort(
      (a, b) =>
        b.count - a.count ||
        compareAnswers(a.asked, b.asked, order) ||
        compareAnswers(a.given, b.given, order),
    )
    .slice(0, limit);
}

/**
 * Accuracy grouped into `WEEKLY_STRIP_WEEKS` (8) rolling 7-day buckets ending
 * on `today`, oldest first.
 */
export function computeWeeklyAccuracy(
  attempts: readonly LearningAttempt[],
  today: LocalDate,
  weeks: number = WEEKLY_STRIP_WEEKS,
): readonly WeeklyAccuracyBucket[] {
  const todayDay = parseLocalDate(today).dayNumber;
  const totalDays = weeks * DAYS_PER_WEEK;

  const buckets = Array.from({ length: weeks }, (_, index) => {
    const endDay = todayDay - DAYS_PER_WEEK * (weeks - 1 - index);
    const startDay = endDay - (DAYS_PER_WEEK - 1);
    return {
      startDate: civilFromDays(startDay),
      endDate: civilFromDays(endDay),
      itemsCorrect: 0,
      itemsTotal: 0,
    };
  });

  for (const attempt of attempts) {
    const delta = todayDay - parseLocalDate(attempt.localDate).dayNumber;
    if (delta < 0 || delta >= totalDays) continue;
    const bucketIndex = weeks - 1 - Math.floor(delta / DAYS_PER_WEEK);
    const bucket = elementAt(buckets, bucketIndex);
    bucket.itemsTotal += attempt.items.length;
    for (const item of attempt.items) {
      if (item.correct) bucket.itemsCorrect += 1;
    }
  }

  return buckets.map((bucket) => ({
    startDate: bucket.startDate,
    endDate: bucket.endDate,
    ...computeAccuracy(bucket.itemsCorrect, bucket.itemsTotal),
  }));
}
