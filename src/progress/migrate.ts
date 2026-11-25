import { z } from "zod";
import {
  GUEST_SCHEMA_VERSION,
  type GuestProgress,
  guestProgressSchema,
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

/**
 * The steps from every older stored version to the current one. Version 1 is
 * the first, so there are none yet. When GUEST_SCHEMA_VERSION goes up, add
 * the step from the version before it here.
 */
export const MIGRATIONS: readonly Migration[] = [];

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
 * `migrations` is the chain to use: MIGRATIONS, except in tests, which prove
 * the chain works before there is a real step in it.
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
