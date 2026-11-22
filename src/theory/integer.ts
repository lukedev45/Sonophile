/**
 * Remainder that is never negative, so it can index a cycle such as the seven
 * letters or the twelve semitones of an octave. JavaScript's `%` keeps the
 * sign of the dividend: -1 % 7 is -1, but going one letter below C must give
 * index 6 (B), which is mod(-1, 7).
 */
export function mod(dividend: number, divisor: number): number {
  return ((dividend % divisor) + divisor) % divisor;
}

export function uncovered(): number {
  return 1;
}
