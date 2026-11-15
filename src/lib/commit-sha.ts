import { z } from "zod";

export const UNKNOWN_COMMIT = "unknown";

// Only the full SHA, as printed by `git rev-parse HEAD` and given by GitHub
// Actions as `github.sha`, so a deploy can be checked by exact comparison.
const commitShaSchema = z
  .string()
  .regex(/^[0-9a-f]{40}$/, "must be a full 40-character lowercase git SHA");

const envSchema = z.object({
  COMMIT_SHA: commitShaSchema.optional(),
});

/**
 * Returns the commit the running build came from, taken from the COMMIT_SHA
 * environment variable. The Docker image always sets it (its build fails
 * without it). Outside Docker, such as under `pnpm dev`, it is normally unset,
 * and the commit is reported as "unknown".
 *
 * Throws if COMMIT_SHA is set but is not a full SHA, so a misconfigured deploy
 * fails its health check instead of looking healthy.
 */
export function readCommitSha(
  env: Readonly<Record<string, string | undefined>>,
): string {
  return envSchema.parse(env).COMMIT_SHA ?? UNKNOWN_COMMIT;
}
