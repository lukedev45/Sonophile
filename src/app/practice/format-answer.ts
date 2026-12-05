/**
 * Formats a stored answer for display: leading flat signs (`b`, `bb`) become
 * `♭` (`♭3`, `♭VII`) while stored and engine text stays ASCII (`b3`, `bVII`).
 */
export function formatAnswer(answer: string): string {
  return answer.replace(/^b+/, (flats) => "♭".repeat(flats.length));
}

/**
 * Accessible name for an answer button. Begins with "Answer" and keeps the
 * visible formatted symbol verbatim so WCAG 2.5.3 (Label in Name) holds.
 */
export function answerButtonLabel(answer: string): string {
  return `Answer ${formatAnswer(answer)}`;
}
