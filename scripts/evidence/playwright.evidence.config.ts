import { defineConfig, devices } from "@playwright/test";

// Dedicated Playwright configuration for Walkthrough Evidence Pack visual
// matrices (scripts/evidence/visual-matrix.spec.ts). Kept separate from
// playwright.config.ts so normal `pnpm test:e2e` stays untouched.

const PORT = Number(process.env.EVIDENCE_PORT ?? "3101");
const BASE_URL = process.env.EVIDENCE_BASE_URL ?? `http://localhost:${PORT}`;
const DATABASE_URL =
  process.env.DATABASE_URL ??
  "postgresql://sonophile:sonophile@127.0.0.1:5432/sonophile";
const BETTER_AUTH_SECRET =
  process.env.BETTER_AUTH_SECRET ??
  "local-e2e-test-secret-not-for-production-0123456789";

export default defineConfig({
  testDir: ".",
  testMatch: /visual-matrix\.spec\.ts/,
  retries: 0,
  forbidOnly: process.env.CI !== undefined,
  reporter: "list",
  use: {
    baseURL: BASE_URL,
  },
  projects: [
    { name: "phone", use: { ...devices["Pixel 7"] } },
    { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
  ],
  ...(process.env.EVIDENCE_BASE_URL === undefined
    ? {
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
          reuseExistingServer: false,
          timeout: 180_000,
        },
      }
    : {}),
});
