export type LevelProgressDisplay = Readonly<{
  questionsAnswered: number;
  sessionsFinished: number;
  bestSessionScore: number | null;
  lastPractisedAt?: string | null;
}>;

/**
 * Formats one level's progress line for `/practice`. Shared by both guest
 * progress (computed locally) and account progress (returned by the server)
 * so both modes display identical numbers.
 */
export function formatLevelProgress(
  progress: LevelProgressDisplay | undefined,
): string | null {
  if (progress === undefined || progress.questionsAnswered === 0) {
    return null;
  }

  const questions =
    progress.questionsAnswered === 1
      ? "1 question"
      : `${progress.questionsAnswered} questions`;

  if (progress.sessionsFinished === 0 || progress.bestSessionScore === null) {
    return questions;
  }

  const sessions =
    progress.sessionsFinished === 1
      ? "1 session"
      : `${progress.sessionsFinished} sessions`;

  return `${questions} · ${sessions} · Best ${progress.bestSessionScore}%`;
}
