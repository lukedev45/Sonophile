import { defineConfig, devices } from "@playwright/test";

// The end-to-end smoke test (e2e/). `pnpm test:e2e` makes a test build of the
// app (fixed questions, no sound; see src/app/test-mode.ts), starts it, and
// plays a guest session in Chromium at a phone's size. The test build goes
// into .next/ like any build, so build again before using .next/ for anything
// else.

const PORT = 3100;

export default defineConfig({
  testDir: "e2e",
  // A retry would hide a flaky failure; the test is deterministic instead.
  retries: 0,
  forbidOnly: process.env.CI !== undefined,
  reporter: process.env.CI === undefined ? "list" : [["list"], ["html"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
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
    },
    url: `http://localhost:${PORT}`,
    // Always a fresh test build: a server already running might not be one.
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
