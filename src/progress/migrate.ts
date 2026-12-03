import { z } from "zod";
import { DEFAULT_DAILY_GOAL } from "@/learning";
import { MAX_SEED } from "@/theory";
import {
  type Attempt,
  countSchema,
  GUEST_SCHEMA_VERSION,
  type GuestProgress,
  guestProgressSchema,
  harmonyAttemptItemSchema,
  instrumentIdSchema,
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

// Frozen Phase 3 & 4 attempt shape (versions 2 and 3), before `sessionKind`
// and `timeZone` were introduced in version 4.
const v23AttemptCommon = {
  id: z.uuidv4(),
  sessionId: z.uuidv4().nullable(),
  levelId: z.string().min(1),
  seed: z.int().min(0).max(MAX_SEED),
  generatorVersion: z.int().min(1),
  key: keyTextSchema,
  instrument: instrumentIdSchema,
  fullyCorrect: z.boolean(),
  responseTimeMs: countSchema,
  cadenceReplays: countSchema,
  questionReplays: countSchema,
  answeredAt: z.iso.datetime(),
};

const v23MelodyAttemptSchema = z.strictObject({
  ...v23AttemptCommon,
  exercise: z.literal("melody"),
  items: z.array(melodyAttemptItemSchema).min(1),
});

const v23HarmonyAttemptSchema = z.strictObject({
  ...v23AttemptCommon,
  exercise: z.literal("harmony"),
  items: z.array(harmonyAttemptItemSchema).min(1),
});

const v23AttemptSchema = z.discriminatedUnion("exercise", [
  v23MelodyAttemptSchema,
  v23HarmonyAttemptSchema,
]);

type V23Attempt = z.infer<typeof v23AttemptSchema>;

// Strict schema for Phase 3's version 2 format.
const v2GuestProgressSchema = z.strictObject({
  schemaVersion: z.literal(2),
  attempts: z.array(v23AttemptSchema),
});

// Strict schema for Phase 4's version 3 format.
const v3GuestProgressSchema = z.strictObject({
  schemaVersion: z.literal(3),
  attempts: z.array(v23AttemptSchema),
  pendingUploads: z.array(v23AttemptSchema),
  declinedImportIds: z.array(z.uuidv4()),
});

function upgradeAttemptToV4(attempt: V23Attempt): Attempt {
  const base = {
    id: attempt.id,
    sessionId: attempt.sessionId,
    sessionKind: "level" as const,
    levelId: attempt.levelId,
    seed: attempt.seed,
    generatorVersion: attempt.generatorVersion,
    key: attempt.key,
    instrument: attempt.instrument,
    fullyCorrect: attempt.fullyCorrect,
    responseTimeMs: attempt.responseTimeMs,
    cadenceReplays: attempt.cadenceReplays,
    questionReplays: attempt.questionReplays,
    answeredAt: attempt.answeredAt,
    timeZone: null,
  };
  if (attempt.exercise === "melody") {
    return { ...base, exercise: "melody", items: attempt.items };
  }
  return { ...base, exercise: "harmony", items: attempt.items };
}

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
  migrate: (data) => {
    const v2 = v2GuestProgressSchema.parse(data);
    return {
      schemaVersion: 3,
      attempts: v2.attempts,
      pendingUploads: [],
      declinedImportIds: [],
    };
  },
};

const FROM_3_TO_4: Migration = {
  from: 3,
  migrate: (data): GuestProgress => {
    const v3 = v3GuestProgressSchema.parse(data);
    return {
      schemaVersion: 4,
      dailyGoal: DEFAULT_DAILY_GOAL,
      attempts: v3.attempts.map(upgradeAttemptToV4),
      pendingUploads: v3.pendingUploads.map(upgradeAttemptToV4),
      declinedImportIds: v3.declinedImportIds,
    };
  },
};

/**
 * The steps from every older stored version to the current one. When
 * GUEST_SCHEMA_VERSION goes up, add the step from the version before it here.
 */
export const MIGRATIONS: readonly Migration[] = [
  FROM_1_TO_2,
  FROM_2_TO_3,
  FROM_3_TO_4,
];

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
