import { elementAt } from "@/theory";
import { addDays, type LocalDate, parseLocalDate } from "./local-date";

export type StreakSummary = Readonly<{
  currentStreak: number;
  longestStreak: number;
}>;

/**
 * Computes current and longest consecutive-day streaks from the set of local
 * dates on which at least one session finished. No streak freezes: current
 * streak counts days ending today, or ending yesterday if today is not counted
 * yet.
 */
export function computeStreaks(
  streakDays: ReadonlySet<LocalDate>,
  today: LocalDate,
): StreakSummary {
  // Validate today even when streakDays is empty.
  parseLocalDate(today);
  if (streakDays.size === 0) {
    return { currentStreak: 0, longestStreak: 0 };
  }

  const yesterday = addDays(today, -1);
  let currentStreak = 0;
  if (streakDays.has(today) || streakDays.has(yesterday)) {
    let cursor = streakDays.has(today) ? today : yesterday;
    while (streakDays.has(cursor)) {
      currentStreak += 1;
      cursor = addDays(cursor, -1);
    }
  }

  const sortedDays = [...streakDays]
    .map((date) => parseLocalDate(date).dayNumber)
    .sort((a, b) => a - b);

  let longestStreak = 1;
  let run = 1;
  for (let index = 1; index < sortedDays.length; index += 1) {
    if (elementAt(sortedDays, index) === elementAt(sortedDays, index - 1) + 1) {
      run += 1;
      if (run > longestStreak) longestStreak = run;
    } else {
      run = 1;
    }
  }

  return { currentStreak, longestStreak };
}
