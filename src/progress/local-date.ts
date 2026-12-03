import type { LocalDate } from "@/learning";

/** Upper bound on IANA time zone strings (longest canonical IANA id is ~32 chars). */
export const MAX_TIME_ZONE_LENGTH = 100;

// Caches validated Intl.DateTimeFormat instances per IANA zone. Only valid
// zones are cached (the IANA database has ~450 zones), so arbitrary untrusted
// input can never grow this map without bound, while repeated schema checks
// and 10,000-attempt summary conversions avoid recreating formatters.
const FORMATTERS = new Map<string, Intl.DateTimeFormat>();

function getFormatter(timeZone: string): Intl.DateTimeFormat | null {
  if (
    timeZone.length === 0 ||
    timeZone.length > MAX_TIME_ZONE_LENGTH ||
    timeZone.trim() !== timeZone
  ) {
    return null;
  }
  const cached = FORMATTERS.get(timeZone);
  if (cached !== undefined) return cached;
  try {
    const formatter = new Intl.DateTimeFormat("en-US-u-ca-gregory", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    FORMATTERS.set(timeZone, formatter);
    return formatter;
  } catch {
    return null;
  }
}

/**
 * Whether `value` is a time zone recognised by the runtime's `Intl` API.
 * Rejects empty strings, leading/trailing whitespace, and oversized strings.
 */
export function isValidTimeZone(value: string): boolean {
  return getFormatter(value) !== null;
}

/**
 * Formats an instant as a canonical `YYYY-MM-DD` Gregorian local date in the
 * given IANA time zone using `Intl.DateTimeFormat.prototype.formatToParts`.
 *
 * Lives at the browser/server boundary so `src/learning/` never sees `Date` or `Intl`.
 */
export function localDateFor(
  instant: Date | string,
  timeZone: string,
): LocalDate {
  const date = typeof instant === "string" ? new Date(instant) : instant;
  if (!Number.isFinite(date.getTime())) {
    throw new RangeError(`Invalid date: ${String(instant)}`);
  }
  const formatter = getFormatter(timeZone);
  if (formatter === null) {
    throw new RangeError(`Unknown time zone: ${JSON.stringify(timeZone)}`);
  }

  const parts = formatter.formatToParts(date);
  let year = "";
  let month = "";
  let day = "";
  for (const part of parts) {
    if (part.type === "year") year = part.value;
    else if (part.type === "month") month = part.value;
    else if (part.type === "day") day = part.value;
  }
  return `${year.padStart(4, "0")}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

/**
 * Returns the runtime's current IANA time zone (e.g. `"Europe/London"`),
 * falling back to `"UTC"` if the environment reports none or an unrecognised one.
 */
export function browserTimeZone(
  resolve: () => string | undefined = () =>
    Intl.DateTimeFormat().resolvedOptions().timeZone,
): string {
  try {
    const candidate = resolve();
    if (candidate !== undefined && isValidTimeZone(candidate)) {
      return candidate;
    }
  } catch {
    // Fall back safely to UTC when Intl options cannot be read.
  }
  return "UTC";
}
