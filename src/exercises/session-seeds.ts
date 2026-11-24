import { createRandom } from "@/theory";

/**
 * The seeds of a session's questions, worked out from one session seed. The
 * app picks the session seed at random; a test can fix it and know every
 * question in advance. Each attempt stores its own question's seed, so the
 * server never needs the session seed.
 *
 * The first seeds are the same however many are asked for.
 */
export function questionSeeds(sessionSeed: number, count: number): number[] {
  if (!Number.isInteger(count) || count < 0) {
    throw new RangeError(
      `The number of questions must be a whole number, 0 or more, not ${count}`,
    );
  }
  const random = createRandom(sessionSeed);
  // 31 random bits each: always a valid seed, from 0 to MAX_SEED.
  return Array.from({ length: count }, () => random.next() >>> 1);
}
