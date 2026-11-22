import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Resolve the "@/..." import alias from tsconfig.json, as Next.js does.
    tsconfigPaths: true,
  },
  test: {
    include: ["src/**/*.test.ts", "deploy/**/*.test.ts", "test/**/*.test.ts"],
    // `pnpm test` runs with coverage on, so CI and the deploy workflow both
    // enforce these thresholds without a separate step. Only src/theory/ is
    // measured: Brief 1.1 requires it to stay at 100%.
    coverage: {
      provider: "v8",
      include: ["src/theory/**/*.ts"],
      exclude: ["src/theory/**/*.test.ts", "src/theory/**/*.testutil.ts"],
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
