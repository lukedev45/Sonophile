/**
 * Formats a stored answer for display: leading flat signs (`b`, `bb`) become
 * `♭` (`♭3`, `♭VII`) while stored and engine text stays ASCII (`b3`, `bVII`).
 */
export function formatAnswer(answer: string): string {
  return answer.replace(/^b+/, (flats) => "♭".repeat(flats.length));
}
