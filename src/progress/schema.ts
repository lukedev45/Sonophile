import { z } from "zod";
import {
  formatKey,
  formatScaleDegree,
  MAX_SEED,
  parseKey,
  parseScaleDegree,
} from "@/theory";

// The format of a guest's progress in browser storage. It is shaped like the
// attempts and attempt_items tables Phase 4 will add, so that a guest's
// progress can be uploaded when they make an account: one attempt per
// question, each holding its items. Stored data is untrusted input (another
// version of the app, a browser extension or a person may have changed it),
// so it is read only through these schemas.

/**
 * The version of the stored format this code reads and writes. Changing the
 * stored shape means bumping this and adding a migration from the old
 * version (migrate.ts).
 */
export const GUEST_SCHEMA_VERSION = 1;

// Text the theory module reads and writes back exactly, so Phase 4 can parse
// every stored key and degree, and each has only one spelling. The theory
// parsers throw on text they cannot read.
function writtenAs<T>(
  parse: (text: string) => T,
  format: (value: T) => string,
): (text: string) => boolean {
  return (text) => {
    try {
      return format(parse(text)) === text;
    } catch {
      return false;
    }
  };
}

const keyText = z
  .string()
  .refine(writtenAs(parseKey, formatKey), 'must be a key, as in "D major"');

// Any degree, not just 1 to 7, so Phase 3's minor keys ("b3") fit as they are.
const degreeText = z
  .string()
  .refine(
    writtenAs(parseScaleDegree, formatScaleDegree),
    'must be a scale degree, as in "3" or "b3"',
  );

const count = z.int().min(0);

// Objects are strict: an unknown field fails validation rather than being
// dropped, because the store writes back what it reads.
const askedSchema = z.strictObject({
  degree: degreeText,
  /** The note's scale position: 0 is the tonic, 7 the tonic an octave up. */
  scalePosition: z.int(),
});

export const attemptItemSchema = z.strictObject({
  /** The item's place in the question, from 0. */
  position: count,
  asked: askedSchema,
  given: degreeText,
  correct: z.boolean(),
});

export const attemptSchema = z.strictObject({
  /** A version 4 UUID, made in the browser (attempt-id.ts). */
  id: z.uuidv4(),
  // Any id, not just today's levels: an attempt at a level that is later
  // retired must still be readable.
  levelId: z.string().min(1),
  seed: z.int().min(0).max(MAX_SEED),
  generatorVersion: z.int().min(1),
  key: keyText,
  fullyCorrect: z.boolean(),
  /** From the end of the first phrase playback to the last note entered. */
  responseTimeMs: count,
  cadenceReplays: count,
  phraseReplays: count,
  /** ISO 8601 in UTC, as Date.prototype.toISOString writes it. */
  answeredAt: z.iso.datetime(),
  items: z.array(attemptItemSchema).min(1),
});

export const guestProgressSchema = z.strictObject({
  schemaVersion: z.literal(GUEST_SCHEMA_VERSION),
  attempts: z.array(attemptSchema),
});

/** One question answered: a row of the future attempts table. */
export type Attempt = z.infer<typeof attemptSchema>;

/** One item of an attempt: a row of the future attempt_items table. */
export type AttemptItem = z.infer<typeof attemptItemSchema>;

/** Everything stored for a guest, at the current version. */
export type GuestProgress = z.infer<typeof guestProgressSchema>;
