import { defineConfig } from "vitest/config";

// Integration tests talk to a real PostgreSQL 18 instance with Prisma
// migrations applied. Files run sequentially so tests sharing one database do
// not race on table cleanup.
export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: {
      "server-only": new URL(
        "./node_modules/server-only/empty.js",
        import.meta.url,
      ).pathname,
    },
  },
  test: {
    include: ["src/**/*.integration.test.ts", "test/**/*.integration.test.ts"],
    fileParallelism: false,
    testTimeout: 15_000,
  },
});
