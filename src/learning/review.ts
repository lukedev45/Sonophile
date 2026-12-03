import {
  chordAnswers,
  type ExerciseQuestion,
  type Level,
  questionForLevel,
  type Skill,
  type SkillId,
  SKILLS,
} from "@/exercises";
import {
  createRandom,
  elementAt,
  formatScaleDegree,
  MAX_SEED,
  modeDegrees,
} from "@/theory";
import {
  MIXUP_WINDOW_ITEMS,
  REVIEW_MAX_SEEDS_PER_QUESTION,
  REVIEW_SESSION_LENGTH,
  REVIEW_WEIGHT_SCALE,
} from "./constants";
import { skillVocabulary } from "./stats";
import type { LearningAttempt, LearningAttemptItem } from "./types";

const SEED_SPACE = MAX_SEED + 1;

/** One question selected for a weighted skill review session. */
export type ReviewQuestionSpec = Readonly<{
  levelId: string;
  seed: number;
  /** The target degree or roman numeral that drove this question's selection. */
  target: string;
}>;

export type SelectReviewQuestionsInput = Readonly<{
  attempts: readonly LearningAttempt[];
  skillId: SkillId;
  /** Playable (open or passed) level ids in `skillId`; defaults to level 1 if empty. */
  openLevelIds: readonly string[];
  reviewSeed: number;
  skills?: readonly Skill[];
  /** Optional generator override used by tests to inspect generation counts. */
  generateQuestion?: (level: Level, seed: number) => ExerciseQuestion;
}>;

/**
 * The answers a level's recipe can actually ask (its degree or chord set, not
 * merely the buttons rendered on screen).
 */
export function askableAnswersForLevel(level: Level): readonly string[] {
  switch (level.exercise) {
    case "melody": {
      const modeList = modeDegrees(level.mode);
      const unique = [...new Set(level.melody.degrees)].sort((a, b) => a - b);
      return unique.map((degreeNumber) =>
        formatScaleDegree(elementAt(modeList, degreeNumber - 1)),
      );
    }
    case "harmony":
      return chordAnswers(level.progression.chords);
  }
}

/**
 * Integer-scaled review weight for `(timesWrong + 1) / (timesAsked + 2)` using
 * half-up integer rounding so `createRandom().weightedPick` stays exact and
 * deterministic across engines. Never returns 0 for valid counts.
 */
export function reviewAnswerWeight(
  timesWrong: number,
  timesAsked: number,
): number {
  const numerator = (timesWrong + 1) * REVIEW_WEIGHT_SCALE;
  const denominator = timesAsked + 2;
  return Math.floor((2 * numerator + denominator) / (2 * denominator));
}

function recentSkillItems(
  attempts: readonly LearningAttempt[],
  skillLevelIds: ReadonlySet<string>,
): readonly LearningAttemptItem[] {
  const ordered = attempts
    .map((attempt, index) => ({ attempt, index }))
    .filter(({ attempt }) => skillLevelIds.has(attempt.levelId))
    .sort(
      (a, b) =>
        a.attempt.answeredAtMs - b.attempt.answeredAtMs || a.index - b.index,
    );

  const items: LearningAttemptItem[] = [];
  for (const { attempt } of ordered) {
    items.push(...attempt.items);
  }
  return items.slice(-MIXUP_WINDOW_ITEMS);
}

type CandidateEntry = Readonly<{
  answer: string;
  levels: readonly Level[];
  weight: number;
}>;

/**
 * Deterministically picks `REVIEW_SESSION_LENGTH` (10) ordinary `(levelId, seed)`
 * questions weighted towards the answers a person gets wrong most often in
 * `skillId`. Generates at most `REVIEW_SESSION_LENGTH * REVIEW_MAX_SEEDS_PER_QUESTION`
 * (2,000) candidate questions per call, so it can never hang.
 */
export function selectReviewQuestions({
  attempts,
  skillId,
  openLevelIds,
  reviewSeed,
  skills = SKILLS,
  generateQuestion = questionForLevel,
}: SelectReviewQuestionsInput): readonly ReviewQuestionSpec[] {
  const skill = skills.find((candidate) => candidate.id === skillId);
  if (skill === undefined) {
    throw new RangeError(`Unknown skill ${JSON.stringify(skillId)}`);
  }
  if (skill.levels.length === 0) {
    throw new RangeError(`Skill ${JSON.stringify(skillId)} has no levels`);
  }

  const openSet = new Set(openLevelIds);
  const matchedOpen = skill.levels.filter((level) => openSet.has(level.id));
  const playableLevels =
    matchedOpen.length > 0 ? matchedOpen : [elementAt(skill.levels, 0)];

  const levelsByAnswer = new Map<string, Level[]>();
  for (const level of playableLevels) {
    for (const answer of askableAnswersForLevel(level)) {
      const existing = levelsByAnswer.get(answer);
      if (existing === undefined) {
        levelsByAnswer.set(answer, [level]);
      } else {
        existing.push(level);
      }
    }
  }

  const skillLevelIds = new Set(skill.levels.map((level) => level.id));
  const recent = recentSkillItems(attempts, skillLevelIds);
  const counts = new Map<string, { asked: number; wrong: number }>();
  for (const item of recent) {
    const entry = counts.get(item.asked) ?? { asked: 0, wrong: 0 };
    entry.asked += 1;
    if (!item.correct) entry.wrong += 1;
    counts.set(item.asked, entry);
  }

  const vocabulary = skillVocabulary(skill);
  const weightedEntries: CandidateEntry[] = [];
  const fallbackEntries: CandidateEntry[] = [];

  for (const answer of vocabulary) {
    const levels = levelsByAnswer.get(answer);
    if (levels === undefined) continue;
    fallbackEntries.push({ answer, levels, weight: 1 });
    const stat = counts.get(answer);
    if (stat !== undefined) {
      weightedEntries.push({
        answer,
        levels,
        weight: reviewAnswerWeight(stat.wrong, stat.asked),
      });
    }
  }

  const candidates =
    weightedEntries.length > 0 ? weightedEntries : fallbackEntries;
  const weights = candidates.map((entry) => entry.weight);

  const random = createRandom(reviewSeed);
  const specs: ReviewQuestionSpec[] = [];

  for (let index = 0; index < REVIEW_SESSION_LENGTH; index += 1) {
    const chosen = random.weightedPick(candidates, weights);
    const level = random.pick(chosen.levels);
    // 31 random bits: always an integer in 0..MAX_SEED.
    const startSeed = random.next() >>> 1;
    let selectedSeed = startSeed;

    for (let offset = 0; offset < REVIEW_MAX_SEEDS_PER_QUESTION; offset += 1) {
      const candidateSeed = (startSeed + offset) % SEED_SPACE;
      const question = generateQuestion(level, candidateSeed);
      if (question.answers.includes(chosen.answer)) {
        selectedSeed = candidateSeed;
        break;
      }
    }

    specs.push({
      levelId: level.id,
      seed: selectedSeed,
      target: chosen.answer,
    });
  }

  return specs;
}
