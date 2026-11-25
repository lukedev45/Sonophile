import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Resolve the "@/..." import alias from tsconfig.json, as Next.js does.
    tsconfigPaths: true,
  },
  test: {
    include: ["src/**/*.test.ts", "deploy/**/*.test.ts", "test/**/*.test.ts"],
    // `pnpm test` runs with coverage on, so CI and the deploy workflow both
    // enforce these thresholds without a separate step. Brief 1.1 requires
    // src/theory/ to stay at 100%; the Phase 2 plan holds src/exercises/ and
    // the guest store in src/progress/ to the same standard.
    coverage: {
      provider: "v8",
      include: [
        "src/theory/**/*.ts",
        "src/exercises/**/*.ts",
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
