import type { Confusion } from "@/exercises";
import {
  REVIEW_MIN_ITEMS,
  type AccuracyStats,
  type LocalDate,
  type WeeklyAccuracyBucket,
} from "@/learning";
import { formatAnswer } from "../practice/format-answer";

export type StatsWindow = "30d" | "all";

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

type ParsedDay = Readonly<{
  month: number;
  day: number;
}>;

function parseMonthDay(date: LocalDate): ParsedDay {
  const parts = date.split("-");
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  return { month, day };
}

/** Formats a `YYYY-MM-DD` local date as `"3 Dec"` without touching `Date`. */
export function formatShortLocalDate(date: LocalDate): string {
  const { month, day } = parseMonthDay(date);
  const label = MONTHS[month - 1];
  if (label === undefined || !Number.isInteger(day)) return date;
  return `${day} ${label}`;
}

/** Formats a rolling 7-day bucket range, e.g. `"27 Nov – 3 Dec"` or `"1–7 Dec"`. */
export function formatWeekRange(bucket: WeeklyAccuracyBucket): string {
  const start = parseMonthDay(bucket.startDate);
  const end = parseMonthDay(bucket.endDate);
  const startMonth = MONTHS[start.month - 1];
  const endMonth = MONTHS[end.month - 1];
  if (startMonth === undefined || endMonth === undefined) {
    return `${bucket.startDate} – ${bucket.endDate}`;
  }
  if (start.month === end.month) {
    return `${start.day}–${end.day} ${endMonth}`;
  }
  return `${start.day} ${startMonth} – ${end.day} ${endMonth}`;
}

/** Accessible summary for one bar in the 8-week accuracy strip. */
export function formatWeekBarLabel(bucket: WeeklyAccuracyBucket): string {
  const range = formatWeekRange(bucket);
  if (bucket.percent === null || bucket.itemsTotal === 0) {
    return `${range}: no items answered`;
  }
  return `${range}: ${bucket.percent}% (${bucket.itemsCorrect} of ${bucket.itemsTotal} items right)`;
}

/** Formats an accuracy percentage or `"—"` when nothing has been answered. */
export function formatAccuracyPercent(accuracy: AccuracyStats): string {
  return accuracy.percent === null ? "—" : `${accuracy.percent}%`;
}

/** Formats question counts cleanly with singular/plural agreement. */
export function formatQuestionCount(count: number): string {
  return count === 1 ? "1 question" : `${count} questions`;
}

/** Formats one mix-up row, e.g. `"Asked 4, answered 5: 7 times"`. */
export function formatMixUpLine(confusion: Confusion<string>): string {
  const times = confusion.count === 1 ? "1 time" : `${confusion.count} times`;
  return `Asked ${formatAnswer(confusion.asked)}, answered ${formatAnswer(confusion.given)}: ${times}`;
}

/** Summarizes how close a skill is to unlocking weighted review sessions. */
export function formatReviewUnlockHint(itemsAnsweredAllTime: number): string {
  const remaining = Math.max(0, REVIEW_MIN_ITEMS - itemsAnsweredAllTime);
  if (remaining === 0) return "Review unlocked";
  const noun = remaining === 1 ? "item" : "items";
  return `Answer ${remaining} more ${noun} in this skill to unlock review (${itemsAnsweredAllTime} of ${REVIEW_MIN_ITEMS}).`;
}
