/**
 * A random seed from 0 to MAX_SEED (2^31 - 1), from the platform's
 * cryptographic generator. Seeds are picked here, outside the pure modules,
 * which only ever receive them. `fill` stands in for getRandomValues in tests.
 */
export function randomSeed(
  fill: (array: Uint32Array) => Uint32Array = (array) =>
    crypto.getRandomValues(array),
): number {
  const [value = 0] = fill(new Uint32Array(1));
  // Dropping the lowest bit leaves 31 random bits: 0 to 2^31 - 1.
  return value >>> 1;
}
