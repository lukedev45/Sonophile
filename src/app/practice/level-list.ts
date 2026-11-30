import { type MelodyLevel, type Skill, SKILLS } from "@/exercises";
import {
  type DegreeNumber,
  formatScaleDegree,
  modeDegrees,
  type ModeName,
} from "@/theory";
import { formatAnswer } from "./format-answer";

/** A skill whose levels are currently playable on /practice (melody until PR 6 wires harmony). */
export type PlayableSkill = Readonly<{
  id: Skill["id"];
  name: string;
  shortName: string;
  levels: readonly MelodyLevel[];
}>;

export const PLAYABLE_SKILLS: readonly PlayableSkill[] = SKILLS.flatMap(
  (skill) => {
    const levels = skill.levels.filter(
      (level): level is MelodyLevel => level.exercise === "melody",
    );
    return levels.length === 0 ? [] : [{ ...skill, levels }];
  },
);

export const PLAYABLE_LEVELS: readonly MelodyLevel[] = PLAYABLE_SKILLS.flatMap(
  (skill) => skill.levels,
);

/** A level with its place on its skill's ladder, as the practice pages show it. */
export type LevelEntry = Readonly<{
  skill: PlayableSkill;
  level: MelodyLevel;
  /** 1 for the first level in the skill. */
  number: number;
  /** The id of the level after it in the same skill, if there is one. */
  nextId: string | undefined;
}>;

/** The level with this id and its place in its skill, or undefined. */
export function levelEntry(levelId: string): LevelEntry | undefined {
  for (const skill of PLAYABLE_SKILLS) {
    const index = skill.levels.findIndex((level) => level.id === levelId);
    const level = skill.levels[index];
    if (level !== undefined) {
      return {
        skill,
        level,
        number: index + 1,
        nextId: skill.levels[index + 1]?.id,
      };
    }
  }
  return undefined;
}

/** "Major melody 3: All seven": the level's heading and page title. */
export function levelTitle({ skill, number, level }: LevelEntry): string {
  return `${skill.shortName} ${number}: ${level.name}`;
}

/** "1 note" or "3 notes": how long each question in the level is. */
export function noteCount(level: MelodyLevel): string {
  const { length } = level.melody;
  return length === 1 ? "1 note" : `${length} notes`;
}

/**
 * Plain-English summary of the degrees a level asks for:
 * `[1, 3, 5]` in major → `"1, 3 or 5"`, in minor → `"1, ♭3 or 5"`;
 * `[1..7]` in major → `"1 to 7"`, in minor → `"1, 2, ♭3, 4, 5, ♭6 or ♭7"`.
 */
export function describeDegrees(
  degrees: readonly DegreeNumber[],
  mode: ModeName = "major",
): string {
  const sorted = [...new Set(degrees)].sort((a, b) => a - b);
  const first = sorted[0];
  const last = sorted.at(-1);
  if (first === undefined || last === undefined) return "";

  const modeList = modeDegrees(mode);
  const labels = sorted.map((number) => {
    const degree = modeList[number - 1];
    return degree === undefined
      ? String(number)
      : formatAnswer(formatScaleDegree(degree));
  });
  const hasAlteration = sorted.some((number) => {
    const degree = modeList[number - 1];
    return degree !== undefined && degree.alteration !== 0;
  });

  if (labels.length === 1) return labels[0] ?? "";
  const contiguous =
    !hasAlteration &&
    sorted.length >= 3 &&
    sorted.every(
      (degree, index) => index === 0 || degree === (sorted[index - 1] ?? 0) + 1,
    );
  if (contiguous) return `${labels[0]} to ${labels.at(-1)}`;
  return `${labels.slice(0, -1).join(", ")} or ${labels.at(-1)}`;
}
