import { z } from "zod";
import { MAX_SEED } from "@/theory";
import {
  attemptSchema,
  countSchema,
  GUEST_SCHEMA_VERSION,
  type GuestProgress,
  guestProgressSchema,
  keyTextSchema,
  melodyAttemptItemSchema,
} from "./schema";

/**
 * One step of the migration chain: turns data stored at version `from` into
 * data at version `from + 1`. A step should parse the old shape with its own
 * schema; if it throws, the data is treated as unreadable.
 */
export type Migration = Readonly<{
  from: number;
  migrate: (data: unknown) => unknown;
}>;

// Strict schema for Phase 2's version 1 format, so corrupt v1 data fails the
// migration and gets backed up under sonophile.guest.unreadable.
const v1AttemptSchema = z.strictObject({
  id: z.uuidv4(),
  levelId: z.string().min(1),
  seed: z.int().min(0).max(MAX_SEED),
  generatorVersion: z.int().min(1),
  key: keyTextSchema,
  fullyCorrect: z.boolean(),
  responseTimeMs: countSchema,
  cadenceReplays: countSchema,
  phraseReplays: countSchema,
  answeredAt: z.iso.datetime(),
  items: z.array(melodyAttemptItemSchema).min(1),
});

const v1GuestProgressSchema = z.strictObject({
  schemaVersion: z.literal(1),
  attempts: z.array(v1AttemptSchema),
});

// Strict schema for Phase 3's version 2 format.
const v2GuestProgressSchema = z.strictObject({
  schemaVersion: z.literal(2),
  attempts: z.array(attemptSchema),
});

const FROM_1_TO_2: Migration = {
  from: 1,
  migrate: (data) => {
    const v1 = v1GuestProgressSchema.parse(data);
    return {
      schemaVersion: 2,
      attempts: v1.attempts.map(({ phraseReplays, ...rest }) => ({
        id: rest.id,
        sessionId: null,
        exercise: "melody",
        levelId: rest.levelId,
        seed: rest.seed,
        generatorVersion: rest.generatorVersion,
        key: rest.key,
        // Phase 2 only had piano, so every stored version 1 attempt was played
        // on piano regardless of any future default instrument.
        instrument: "piano",
        fullyCorrect: rest.fullyCorrect,
        responseTimeMs: rest.responseTimeMs,
        cadenceReplays: rest.cadenceReplays,
        questionReplays: phraseReplays,
        answeredAt: rest.answeredAt,
        items: rest.items,
      })),
    };
  },
};

const FROM_2_TO_3: Migration = {
  from: 2,
  migrate: (data): GuestProgress => {
    const v2 = v2GuestProgressSchema.parse(data);
    return {
      schemaVersion: 3,
      attempts: v2.attempts,
      pendingUploads: [],
      declinedImportIds: [],
    };
  },
};

/**
 * The steps from every older stored version to the current one. When
 * GUEST_SCHEMA_VERSION goes up, add the step from the version before it here.
 */
export const MIGRATIONS: readonly Migration[] = [FROM_1_TO_2, FROM_2_TO_3];

export type MigrationResult =
  /** Readable, at the current version (migrated if it was older). */
  | Readonly<{ status: "current"; progress: GuestProgress }>
  /** Written by a newer version of the app, so this code must not touch it. */
  | Readonly<{ status: "newer"; schemaVersion: number }>
  /** Not guest progress this code can read or migrate. */
  | Readonly<{ status: "invalid" }>;

// Only the version is read first: the rest of the shape depends on it.
const versionSchema = z.object({ schemaVersion: z.int() });

/**
 * Brings parsed stored data up to the current version and validates it.
 * `migrations` is the chain to use: MIGRATIONS, except in tests that exercise
 * multi-step chains or failing migrations.
 */
export function migrateGuestProgress(
  data: unknown,
  migrations: readonly Migration[] = MIGRATIONS,
): MigrationResult {
  const version = versionSchema.safeParse(data);
  if (!version.success) return { status: "invalid" };
  const { schemaVersion } = version.data;
  if (schemaVersion > GUEST_SCHEMA_VERSION) {
    return { status: "newer", schemaVersion };
  }

  let current = data;
  for (let from = schemaVersion; from < GUEST_SCHEMA_VERSION; from += 1) {
    const step = migrations.find((migration) => migration.from === from);
    if (step === undefined) return { status: "invalid" };
    try {
      current = step.migrate(current);
    } catch {
      return { status: "invalid" };
    }
  }

  const parsed = guestProgressSchema.safeParse(current);
  return parsed.success
    ? { status: "current", progress: parsed.data }
    : { status: "invalid" };
}
