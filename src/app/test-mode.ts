import { z } from "zod";
import { randomSeed } from "@/lib/random-seed";

// Test builds, for the Playwright smoke test (e2e/). A test build uses a
// fixed session seed, so the test knows every question in advance by calling
// makeQuestion itself, and a silent player that finishes each sound at once.
// Only the e2e run sets the flag, at build time; Next.js writes its value into
// the code then, so a production build cannot be switched into test mode.

/** The session seed every test build uses. */
export const TEST_SESSION_SEED = 20_261_126;

const flagSchema = z.literal("1").optional();

/** Reads the flag; anything but "1" or unset is a mistake, so it throws. */
export function testModeFrom(value: string | undefined): boolean {
  const parsed = flagSchema.safeParse(value);
  if (!parsed.success) {
    throw new Error(
      `NEXT_PUBLIC_SONOPHILE_TEST_MODE must be "1" or unset, not ${JSON.stringify(value)}`,
    );
  }
  return parsed.data === "1";
}

/**
 * Whether this is a test build. Next.js replaces only this exact expression,
 * process.env.NEXT_PUBLIC_…, so it must be written out in full.
 */
export const TEST_MODE = testModeFrom(
  process.env.NEXT_PUBLIC_SONOPHILE_TEST_MODE,
);

/** The seed for a new session: fixed in a test build, random otherwise. */
export function sessionSeed(testMode: boolean = TEST_MODE): number {
  return testMode ? TEST_SESSION_SEED : randomSeed();
}
