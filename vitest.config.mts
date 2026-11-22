import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Resolve the "@/..." import alias from tsconfig.json, as Next.js does.
    tsconfigPaths: true,
  },
  test: {
    include: ["src/**/*.test.ts", "deploy/**/*.test.ts"],
  },
});
