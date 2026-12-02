import { defineConfig, devices } from "@playwright/test";

// The end-to-end test suite (e2e/). `pnpm test:e2e` makes a test build of the
// app (fixed questions, no sound; see src/app/test-mode.ts), starts it against
// PostgreSQL 18, and runs guest and account flows in Chromium at a phone's
// size. The test build goes into .next/ like any build, so build again before
// using .next/ for anything else.

const PORT = 3100;
const BASE_URL = `http://localhost:${PORT}`;

// Local defaults match compose.yaml so `pnpm test:e2e` works locally as well
// as in CI (where ci.yml injects its own service-container DATABASE_URL and
// BETTER_AUTH_SECRET).
const DATABASE_URL =
  process.env.DATABASE_URL ??
  "postgresql://sonophile:sonophile@127.0.0.1:5432/sonophile";
const BETTER_AUTH_SECRET =
  process.env.BETTER_AUTH_SECRET ??
  "local-e2e-test-secret-not-for-production-0123456789";

export default defineConfig({
  testDir: "e2e",
  // A retry would hide a flaky failure; the test is deterministic instead.
  retries: 0,
  forbidOnly: process.env.CI !== undefined,
  reporter: process.env.CI === undefined ? "list" : [["list"], ["html"]],
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
  },
  // The site is built for phones first.
  projects: [{ name: "phone", use: { ...devices["Pixel 7"] } }],
  webServer: {
    command: "pnpm build && scripts/start-standalone.sh",
    env: {
      NEXT_PUBLIC_SONOPHILE_TEST_MODE: "1",
      PORT: String(PORT),
      HOSTNAME: "localhost",
      DATABASE_URL,
      BETTER_AUTH_SECRET,
      BETTER_AUTH_URL: BASE_URL,
    },
    url: BASE_URL,
    // Always a fresh test build: a server already running might not be one.
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
