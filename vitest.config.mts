import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Resolve the "@/..." import alias from tsconfig.json, as Next.js does.
    tsconfigPaths: true,
    alias: {
      // Next.js resolves `server-only` via its react-server export condition on
      // the server and throws in Client Components. Vitest runs in plain Node,
      // so map the marker to its empty entry for unit tests.
      "server-only": new URL(
        "./node_modules/server-only/empty.js",
        import.meta.url,
      ).pathname,
    },
  },
  test: {
    include: ["src/**/*.test.ts", "deploy/**/*.test.ts", "test/**/*.test.ts"],
    // Integration tests need a live PostgreSQL instance and run under
    // `pnpm test:integration` (vitest.integration.config.mts).
    exclude: ["src/**/*.integration.test.ts", "test/**/*.integration.test.ts"],
    // `pnpm test` runs with coverage on, so CI and the deploy workflow both
    // enforce these thresholds without a separate step. Brief 1.1 requires
    // src/theory/ to stay at 100%; the Phase 2 plan holds src/exercises/ and
    // the guest store in src/progress/ to the same standard.
    coverage: {
      provider: "v8",
      include: [
        "src/theory/**/*.ts",
        "src/exercises/**/*.ts",
        "src/learning/**/*.ts",
        "src/progress/**/*.ts",
      ],
      exclude: ["src/**/*.test.ts", "src/**/*.testutil.ts"],
      reporter: ["text", "html"],
      thresholds: {
        lines: 100,
        branches: 100,
        functions: 100,
        statements: 100,
      },
    },
  },
});
