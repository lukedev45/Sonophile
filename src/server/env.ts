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

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

const optionalNonEmptyString = z.preprocess(
  (value) =>
    typeof value === "string" && value.trim() === "" ? undefined : value,
  z.string().min(1).optional(),
);

const optionalEmail = z.preprocess(
  (value) =>
    typeof value === "string" && value.trim() === "" ? undefined : value,
  z
    .email({ error: "SES_FROM_ADDRESS must be a valid email address" })
    .optional(),
);

const databaseEnvSchema = z.object({
  DATABASE_URL: z
    .string({ error: "DATABASE_URL is required" })
    .refine(isPostgresUrl, {
      message: "DATABASE_URL must be a valid postgresql:// or postgres:// URL",
    }),
  DATABASE_SSL_CA_PATH: optionalNonEmptyString,
});

const authEnvSchema = z
  .object({
    BETTER_AUTH_SECRET: z
      .string({ error: "BETTER_AUTH_SECRET is required" })
      .min(32, {
        message: "BETTER_AUTH_SECRET must be at least 32 characters",
      }),
    BETTER_AUTH_URL: z
      .string({ error: "BETTER_AUTH_URL is required" })
      .refine(isHttpUrl, {
        message: "BETTER_AUTH_URL must be a valid http:// or https:// URL",
      }),
    GOOGLE_CLIENT_ID: optionalNonEmptyString,
    GOOGLE_CLIENT_SECRET: optionalNonEmptyString,
    SES_FROM_ADDRESS: optionalEmail,
    AWS_REGION: optionalNonEmptyString,
  })
  .superRefine((data, ctx) => {
    const hasId = data.GOOGLE_CLIENT_ID !== undefined;
    const hasSecret = data.GOOGLE_CLIENT_SECRET !== undefined;
    if (hasId !== hasSecret) {
      ctx.addIssue({
        code: "custom",
        message:
          "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must either both be set or both be omitted",
      });
    }
  });

export type DatabaseEnv = Readonly<z.infer<typeof databaseEnvSchema>>;

export type AuthEnv = Readonly<{
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  GOOGLE_CLIENT_ID: string | undefined;
  GOOGLE_CLIENT_SECRET: string | undefined;
  SES_FROM_ADDRESS: string | undefined;
  AWS_REGION: string;
}>;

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

/**
 * Parses and validates Better Auth and SES configuration from an env record.
 * Never includes secret values in error messages.
 */
export function parseAuthEnv(
  source: Readonly<Record<string, string | undefined>>,
): AuthEnv {
  const result = authEnvSchema.safeParse(source);
  if (!result.success) {
    const summary = result.error.issues
      .map((issue) => issue.message)
      .join("; ");
    throw new Error(`Invalid auth environment: ${summary}`);
  }
  return {
    BETTER_AUTH_SECRET: result.data.BETTER_AUTH_SECRET,
    BETTER_AUTH_URL: result.data.BETTER_AUTH_URL,
    GOOGLE_CLIENT_ID: result.data.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: result.data.GOOGLE_CLIENT_SECRET,
    SES_FROM_ADDRESS: result.data.SES_FROM_ADDRESS,
    AWS_REGION: result.data.AWS_REGION ?? "eu-north-1",
  };
}

/** Reads and validates auth environment variables from `process.env`. */
export function getAuthEnv(): AuthEnv {
  return parseAuthEnv(process.env);
}

/**
 * Whether both database and auth environment variables are present and valid.
 * Allows guest routes, static builds and the Docker smoke test to run without
 * auth secrets configured.
 */
export function isAuthConfigured(
  source: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return (
    databaseEnvSchema.safeParse(source).success &&
    authEnvSchema.safeParse(source).success
  );
}
