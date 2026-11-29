import { type Level, LEVELS } from "@/exercises";
import type { DegreeNumber } from "@/theory";

/** A level with its place on the ladder, as the practice pages show it. */
export type LevelEntry = Readonly<{
  level: Level;
  /** 1 for the first level. */
  number: number;
  /** The id of the level after it, if there is one. */
  nextId: string | undefined;
}>;

/** The level with this id and its place on the ladder, or undefined. */
export function levelEntry(levelId: string): LevelEntry | undefined {
  const index = LEVELS.findIndex((level) => level.id === levelId);
  const level = LEVELS[index];
  if (level === undefined) return undefined;
  return { level, number: index + 1, nextId: LEVELS[index + 1]?.id };
}

/** "Level 3: All seven": the level's heading and page title. */
export function levelTitle({ number, level }: LevelEntry): string {
  return `Level ${number}: ${level.name}`;
}

/** "1 note" or "3 notes": how long each question in the level is. */
export function noteCount(level: Level): string {
  const { length } = level.melody;
  return length === 1 ? "1 note" : `${length} notes`;
}

/**
 * Plain-English summary of the degrees a level asks for:
 * `[1, 3, 5]` → `"1, 3 or 5"`, `[1, 2, 3, 4, 5]` → `"1 to 5"`,
 * `[1..7]` → `"1 to 7"`.
 */
export function describeDegrees(degrees: readonly DegreeNumber[]): string {
  const sorted = [...new Set(degrees)].sort((a, b) => a - b);
  const first = sorted[0];
  const last = sorted.at(-1);
  if (first === undefined || last === undefined) return "";
  if (sorted.length === 1) return String(first);
  const contiguous =
    sorted.length >= 3 &&
    sorted.every(
      (degree, index) => index === 0 || degree === (sorted[index - 1] ?? 0) + 1,
    );
  if (contiguous) return `${first} to ${last}`;
  return `${sorted.slice(0, -1).join(", ")} or ${last}`;
}
