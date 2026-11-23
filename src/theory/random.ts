import { elementAt } from "./element-at";

// Seeded randomness. Generated questions must be the same in every browser and
// in Node, because the server regenerates a question from its seed to check the
// answer. So everything here is integer arithmetic: additions, bit operations,
// Math.imul (an exact 32-bit integer multiply) and multiplications and
// divisions whose results stay exact. Never Math.random or the clock.

/** Seeds fit a Postgres integer column: 0 to 2,147,483,647 (2^31 - 1). */
export const MAX_SEED = 2147483647;

// 2^32: turns a 32-bit unsigned integer into a fraction of the full range.
const TWO_TO_THE_32 = 4294967296;

// The largest range int() accepts. A 32-bit draw times a range below 2^21
// stays below 2^53, so the multiplication in int() is exact in every engine.
const MAX_RANGE = 2097152;

/**
 * A stream of random numbers from a seed. Every method takes exactly one draw
 * from the stream, except shuffle, which takes one per item after the first.
 * The order of draws is part of any output built from them.
 */
export type Random = Readonly<{
  /** The next 32-bit unsigned integer. */
  next: () => number;
  /** An integer from `min` to `max`, both included. */
  int: (min: number, max: number) => number;
  /** One item, each equally likely. Takes one draw. */
  pick: <T>(items: readonly T[]) => T;
  /** One item, chosen in proportion to its integer weight. */
  weightedPick: <T>(items: readonly T[], weights: readonly number[]) => T;
  /** A shuffled copy (Fisher–Yates). */
  shuffle: <T>(items: readonly T[]) => T[];
}>;

/**
 * splitmix32: turns one 32-bit seed into a stream of well-mixed 32-bit values,
 * so that nearby seeds (1, 2, 3) give unrelated output. Used only to fill
 * sfc32's state.
 */
function splitmix32(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x9e3779b9) | 0;
    let mixed = state ^ (state >>> 16);
    mixed = Math.imul(mixed, 0x21f0aaad);
    mixed ^= mixed >>> 15;
    mixed = Math.imul(mixed, 0x735a2d97);
    return (mixed ^ (mixed >>> 15)) >>> 0;
  };
}

/**
 * sfc32 (Chris Doty-Humphrey's Small Fast Counting generator, 32-bit), a
 * published generator that passes the standard statistical test suites.
 */
function sfc32(seeds: () => number): () => number {
  let a = seeds() | 0;
  let b = seeds() | 0;
  let c = seeds() | 0;
  let d = seeds() | 0;
  const next = (): number => {
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return t >>> 0;
  };
  // Mix the seeded state before use, as the generator's author recommends.
  for (let round = 0; round < 12; round += 1) next();
  return next;
}

function checkSeed(seed: number): void {
  if (!Number.isInteger(seed) || seed < 0 || seed > MAX_SEED) {
    throw new RangeError(
      `A seed must be an integer from 0 to ${MAX_SEED}, not ${seed}`,
    );
  }
}

/** A seeded random stream. The same seed always gives the same draws. */
export function createRandom(seed: number): Random {
  checkSeed(seed);
  const next = sfc32(splitmix32(seed));

  const int = (min: number, max: number): number => {
    const size = max - min + 1;
    if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || size < 1) {
      throw new RangeError(`No integers from ${min} to ${max}`);
    }
    if (size > MAX_RANGE) {
      throw new RangeError(
        `A range of ${size} integers is too large; the most is ${MAX_RANGE}`,
      );
    }
    // Scales the draw into the range without a retry loop. Exact (see
    // MAX_RANGE); the bias is at most size / 2^32, far below audible.
    return min + Math.floor((next() * size) / TWO_TO_THE_32);
  };

  const weightedPick = <T>(items: readonly T[], weights: readonly number[]) => {
    if (weights.length !== items.length) {
      throw new RangeError(
        `${items.length} items need ${items.length} weights, not ${weights.length}`,
      );
    }
    let total = 0;
    for (const weight of weights) {
      if (!Number.isInteger(weight) || weight < 0) {
        throw new RangeError(
          `Weights must be whole numbers, 0 or more, not ${weight}`,
        );
      }
      total += weight;
    }
    if (total === 0) {
      throw new RangeError("At least one weight must be above 0");
    }
    // One draw, then walk the weights until it falls inside one of them.
    let remaining = int(0, total - 1);
    let index = 0;
    while (remaining >= elementAt(weights, index)) {
      remaining -= elementAt(weights, index);
      index += 1;
    }
    return elementAt(items, index);
  };

  return {
    next,
    int,
    pick: (items) => {
      if (items.length === 0) {
        throw new RangeError("Cannot pick from an empty list");
      }
      return elementAt(items, int(0, items.length - 1));
    },
    weightedPick,
    shuffle: (items) => {
      const result = [...items];
      for (let index = result.length - 1; index > 0; index -= 1) {
        const other = int(0, index);
        const swapped = elementAt(result, other);
        result[other] = elementAt(result, index);
        result[index] = swapped;
      }
      return result;
    },
  };
}
