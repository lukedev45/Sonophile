import { z } from "zod";
import { INSTRUMENT_IDS } from "@/audio";
import {
  formatKey,
  formatRomanNumeral,
  formatScaleDegree,
  MAX_SEED,
  parseKey,
  parseRomanNumeral,
  parseScaleDegree,
} from "@/theory";
import { isValidTimeZone } from "./local-date";

// The format of a guest's progress in browser storage. It mirrors the
// attempts and attempt_items tables so a guest's progress can be uploaded when
// they make an account: one attempt per question, each holding its items.
// Stored data is untrusted input, so it is read only through these schemas.

/**
 * The version of the stored format this code reads and writes. Changing the
 * stored shape means bumping this and adding a migration from the old
 * version (migrate.ts).
 */
export const GUEST_SCHEMA_VERSION = 4;

// Text the theory module reads and writes back exactly, so the server can parse
// every stored key, degree and numeral, and each has only one spelling.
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

/** Strict canonical key text, shared with migration schemas. */
export const keyTextSchema = z
  .string()
  .refine(writtenAs(parseKey, formatKey), 'must be a key, as in "D major"');

// Any degree, not just 1 to 7, so minor and modal keys ("b3", "#4") fit as they are.
const degreeText = z
  .string()
  .refine(
    writtenAs(parseScaleDegree, formatScaleDegree),
    'must be a scale degree, as in "3" or "b3"',
  );

const numeralText = z
  .string()
  .refine(
    writtenAs(parseRomanNumeral, formatRomanNumeral),
    'must be a roman numeral, as in "I", "vi" or "bVII"',
  );

export const instrumentIdSchema = z.enum(INSTRUMENT_IDS);

/** Maximum signed 32-bit PostgreSQL INTEGER value (`INT4`). */
export const MAX_INT4 = 2_147_483_647;

/** Non-negative 32-bit integer count, shared with migration schemas. */
export const countSchema = z.int().min(0).max(MAX_INT4);

/** Whether an attempt belongs to a level run or a weighted skill review. */
export const sessionKindSchema = z.enum(["level", "review"]);

/** An IANA time zone recognised by the runtime's `Intl` API. */
export const timeZoneSchema = z
  .string()
  .refine(
    isValidTimeZone,
    'must be an IANA time zone, as in "Europe/London" or "Pacific/Auckland"',
  );

/** Daily session goal: 1, 2 or 3 finished sessions per local day. */
export const dailyGoalSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
]);

// Objects are strict: an unknown field fails validation rather than being
// dropped, because the store writes back what it reads.
const melodyAskedSchema = z.strictObject({
  degree: degreeText,
  /** The note's scale position: 0 is the tonic, 7 the tonic an octave up. */
  scalePosition: z.int().min(-MAX_INT4).max(MAX_INT4),
});

export const melodyAttemptItemSchema = z.strictObject({
  /** The item's place in the question, from 0. */
  position: countSchema,
  asked: melodyAskedSchema,
  given: degreeText,
  correct: z.boolean(),
});

const harmonyAskedSchema = z.strictObject({
  numeral: numeralText,
});

export const harmonyAttemptItemSchema = z.strictObject({
  /** The item's place in the question, from 0. */
  position: countSchema,
  asked: harmonyAskedSchema,
  given: numeralText,
  correct: z.boolean(),
});

export const attemptItemSchema = z.union([
  melodyAttemptItemSchema,
  harmonyAttemptItemSchema,
]);

const attemptIdentityFields = {
  /** A version 4 UUID, made in the browser (attempt-id.ts). */
  id: z.uuidv4(),
  /**
   * A version 4 UUID made when the session started, shared by its questions;
   * null for attempts migrated from version 1.
   */
  sessionId: z.uuidv4().nullable(),
  /** "level" for ordinary level sessions, "review" for weighted reviews. */
  sessionKind: sessionKindSchema,
};

const attemptBodyFields = {
  // Any id, not just today's levels: an attempt at a level that is later
  // retired must still be readable.
  levelId: z.string().min(1),
  seed: z.int().min(0).max(MAX_SEED),
  generatorVersion: z.int().min(1).max(MAX_INT4),
  key: keyTextSchema,
  instrument: instrumentIdSchema,
  fullyCorrect: z.boolean(),
  /** From the end of the first question playback to the last answer entered. */
  responseTimeMs: countSchema,
  cadenceReplays: countSchema,
  questionReplays: countSchema,
  /** ISO 8601 in UTC, as Date.prototype.toISOString writes it. */
  answeredAt: z.iso.datetime(),
  /** Browser IANA time zone when answered; null for pre-Phase-5 attempts. */
  timeZone: timeZoneSchema.nullable(),
};

export const melodyAttemptSchema = z.strictObject({
  ...attemptIdentityFields,
  exercise: z.literal("melody"),
  ...attemptBodyFields,
  items: z.array(melodyAttemptItemSchema).min(1),
});

export const harmonyAttemptSchema = z.strictObject({
  ...attemptIdentityFields,
  exercise: z.literal("harmony"),
  ...attemptBodyFields,
  items: z.array(harmonyAttemptItemSchema).min(1),
});

export const attemptSchema = z.discriminatedUnion("exercise", [
  melodyAttemptSchema,
  harmonyAttemptSchema,
]);

export const guestProgressSchema = z.strictObject({
  schemaVersion: z.literal(GUEST_SCHEMA_VERSION),
  /** Guest's daily session goal (1, 2 or 3 finished sessions per local day). */
  dailyGoal: dailyGoalSchema,
  /** Attempts practised while signed out (never uploaded without user consent). */
  attempts: z.array(attemptSchema),
  /** Signed-in attempts saved locally first until confirmed by POST /api/attempts. */
  pendingUploads: z.array(attemptSchema),
  /** Guest attempt ids the user chose not to import on this device. */
  declinedImportIds: z.array(z.uuidv4()),
});

export const attemptUploadResultSchema = z.discriminatedUnion("status", [
  z.strictObject({ id: z.uuidv4(), status: z.literal("stored") }),
  z.strictObject({ id: z.uuidv4(), status: z.literal("duplicate") }),
  z.strictObject({
    id: z.uuidv4(),
    status: z.literal("rejected"),
    reason: z.string(),
  }),
]);

export const postAttemptsResponseSchema = z.strictObject({
  results: z.array(attemptUploadResultSchema),
});

/** Per-attempt result returned by `POST /api/attempts`. */
export type AttemptUploadResult = z.infer<typeof attemptUploadResultSchema>;

/** One answered melody question. */
export type MelodyAttempt = z.infer<typeof melodyAttemptSchema>;

/** One answered harmony question. */
export type HarmonyAttempt = z.infer<typeof harmonyAttemptSchema>;

/** One question answered: mirrors a row of the attempts table. */
export type Attempt = z.infer<typeof attemptSchema>;

/** One item of a melody attempt. */
export type MelodyAttemptItem = z.infer<typeof melodyAttemptItemSchema>;

/** One item of a harmony attempt. */
export type HarmonyAttemptItem = z.infer<typeof harmonyAttemptItemSchema>;

/** One item of an attempt: mirrors a row of the attempt_items table. */
export type AttemptItem = z.infer<typeof attemptItemSchema>;

/** Everything stored for a guest, at the current version. */
export type GuestProgress = z.infer<typeof guestProgressSchema>;
