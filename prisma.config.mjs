import { defineConfig } from "prisma/config";

// Plain ESM (.mjs) so `prisma migrate deploy` runs inside the lean production
// Docker runtime without TypeScript installed. Reads process.env directly
// instead of prisma/config's throwing env() helper so `prisma generate` works
// during builds where DATABASE_URL is intentionally unset.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: process.env.DATABASE_URL ?? "",
  },
});
