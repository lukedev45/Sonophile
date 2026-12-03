// Pure civil-calendar arithmetic on YYYY-MM-DD local date strings. Uses
// integer arithmetic only (no Date or Intl), so date windows and streaks give
// identical results in every browser and in Node.

/** A calendar date in canonical ISO-8601 form, `YYYY-MM-DD`. */
export type LocalDate = string;

export type ParsedLocalDate = Readonly<{
  year: number;
  month: number;
  day: number;
  /** Days since 1970-01-01 (can be negative for earlier dates). */
  dayNumber: number;
}>;

const LOCAL_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad(value: number, width: number): string {
  return String(value).padStart(width, "0");
}

/**
 * Days since 1970-01-01 for a Gregorian civil date (Howard Hinnant's algorithm).
 */
export function daysFromCivil(
  year: number,
  month: number,
  day: number,
): number {
  const adjustedYear = month <= 2 ? year - 1 : year;
  const era = Math.floor(adjustedYear / 400);
  const yearOfEra = adjustedYear - era * 400;
  const dayOfYear =
    Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const dayOfEra =
    yearOfEra * 365 +
    Math.floor(yearOfEra / 4) -
    Math.floor(yearOfEra / 100) +
    dayOfYear;
  return era * 146_097 + dayOfEra - 719_468;
}

/**
 * Formats a day number (days since 1970-01-01) as a canonical `YYYY-MM-DD`
 * Gregorian calendar date. Throws `RangeError` if `dayNumber` is not a safe integer.
 */
export function civilFromDays(dayNumber: number): LocalDate {
  if (!Number.isSafeInteger(dayNumber)) {
    throw new RangeError(
      `Day number must be a safe integer, not ${String(dayNumber)}`,
    );
  }
  const shifted = dayNumber + 719_468;
  const era = Math.floor(shifted / 146_097);
  const dayOfEra = shifted - era * 146_097;
  const yearOfEra = Math.floor(
    (dayOfEra -
      Math.floor(dayOfEra / 1_460) +
      Math.floor(dayOfEra / 36_524) -
      Math.floor(dayOfEra / 146_096)) /
      365,
  );
  const rawYear = yearOfEra + era * 400;
  const dayOfYear =
    dayOfEra -
    (365 * yearOfEra + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100));
  const marchMonth = Math.floor((5 * dayOfYear + 2) / 153);
  const day = dayOfYear - Math.floor((153 * marchMonth + 2) / 5) + 1;
  const month = marchMonth + (marchMonth < 10 ? 3 : -9);
  const year = rawYear + (month <= 2 ? 1 : 0);
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

/**
 * Parses and validates a canonical `YYYY-MM-DD` date string. Rejects impossible
 * dates such as `2026-02-29` or `2026-04-31` via civil round-trip.
 */
export function parseLocalDate(text: string): ParsedLocalDate {
  const match = LOCAL_DATE_PATTERN.exec(text);
  if (match === null) {
    throw new RangeError(`Expected a YYYY-MM-DD local date, got ${text}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    throw new RangeError(`Invalid calendar date ${text}`);
  }
  const dayNumber = daysFromCivil(year, month, day);
  if (civilFromDays(dayNumber) !== text) {
    throw new RangeError(`Invalid calendar date ${text}`);
  }
  return { year, month, day, dayNumber };
}

/** Whether `text` is a valid canonical Gregorian `YYYY-MM-DD` local date. */
export function isValidLocalDate(text: string): boolean {
  try {
    parseLocalDate(text);
    return true;
  } catch {
    return false;
  }
}

/** Shifts `date` by `deltaDays` whole calendar days. */
export function addDays(date: LocalDate, deltaDays: number): LocalDate {
  if (!Number.isSafeInteger(deltaDays)) {
    throw new RangeError(
      `Day offset must be a safe integer, not ${String(deltaDays)}`,
    );
  }
  return civilFromDays(parseLocalDate(date).dayNumber + deltaDays);
}

/** Whole calendar days from `earlier` to `later` (`later - earlier`). */
export function diffDays(later: LocalDate, earlier: LocalDate): number {
  return parseLocalDate(later).dayNumber - parseLocalDate(earlier).dayNumber;
}
