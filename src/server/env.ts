import "server-only";
import { z } from "zod";

// Server environment variables are parsed lazily by domain rather than on
// module load, so static builds, /api/health and the Docker smoke test succeed
// without a database or auth secrets configured.

function isPostgresUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "postgresql:" || parsed.protocol === "postgres:";
  } catch {
    return false;
  }
}

const optionalNonEmptyString = z.preprocess(
  (value) =>
    typeof value === "string" && value.trim() === "" ? undefined : value,
  z.string().min(1).optional(),
);

const databaseEnvSchema = z.object({
  DATABASE_URL: z
    .string({ error: "DATABASE_URL is required" })
    .refine(isPostgresUrl, {
      message: "DATABASE_URL must be a valid postgresql:// or postgres:// URL",
    }),
  DATABASE_SSL_CA_PATH: optionalNonEmptyString,
});

export type DatabaseEnv = Readonly<z.infer<typeof databaseEnvSchema>>;

/**
 * Parses and validates database configuration from an env record. Error
 * messages intentionally name only the failing variable, never its value, so
 * credentials cannot leak into logs.
 */
export function parseDatabaseEnv(
  source: Readonly<Record<string, string | undefined>>,
): DatabaseEnv {
  const result = databaseEnvSchema.safeParse(source);
  if (!result.success) {
    const summary = result.error.issues
      .map((issue) => issue.message)
      .join("; ");
    throw new Error(`Invalid database environment: ${summary}`);
  }
  return result.data;
}

/** Reads and validates database environment variables from `process.env`. */
export function getDatabaseEnv(): DatabaseEnv {
  return parseDatabaseEnv(process.env);
}
