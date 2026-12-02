import "server-only";
import { readFileSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool, type PoolConfig } from "pg";
import { type DatabaseEnv, getDatabaseEnv } from "./env";
import { PrismaClient } from "./generated/prisma/client";

/**
 * Maximum PostgreSQL connections held by one Node process. Kept small for a
 * single t4g.micro app container talking to a db.t4g.micro RDS instance.
 */
export const DB_POOL_MAX = 5;

const DB_CONNECTION_TIMEOUT_MS = 5_000;
const DB_IDLE_TIMEOUT_MS = 30_000;

type DbHandle = Readonly<{
  prisma: PrismaClient;
  pool: Pool;
}>;

// Stored on globalThis so Next.js dev hot-reloads reuse one pool instead of
// leaking connections on every edit.
const globalForDb = globalThis as { __sonophileDb?: DbHandle };

function readUtf8File(filePath: string): string {
  return readFileSync(filePath, "utf8");
}

function stripSslQueryParams(databaseUrl: string): string {
  const parsed = new URL(databaseUrl);
  for (const param of [
    "ssl",
    "sslmode",
    "sslrootcert",
    "sslcert",
    "sslkey",
    "uselibpqcompat",
  ]) {
    parsed.searchParams.delete(param);
  }
  return parsed.toString();
}

/**
 * Builds the `pg.Pool` configuration from validated environment variables.
 * When `DATABASE_SSL_CA_PATH` is set (production RDS), strict TLS verification
 * is enabled explicitly with the shipped RDS CA bundle. Query-string SSL
 * options are stripped from `connectionString` first because `pg`'s
 * `ConnectionParameters` merges parsed URL parameters over `config.ssl`.
 */
export function buildPoolConfig(
  env: DatabaseEnv,
  readFile: (filePath: string) => string = readUtf8File,
): PoolConfig {
  const config: PoolConfig = {
    connectionString:
      env.DATABASE_SSL_CA_PATH === undefined
        ? env.DATABASE_URL
        : stripSslQueryParams(env.DATABASE_URL),
    max: DB_POOL_MAX,
    connectionTimeoutMillis: DB_CONNECTION_TIMEOUT_MS,
    idleTimeoutMillis: DB_IDLE_TIMEOUT_MS,
  };

  if (env.DATABASE_SSL_CA_PATH !== undefined) {
    config.ssl = {
      ca: readFile(env.DATABASE_SSL_CA_PATH),
      rejectUnauthorized: true,
    };
  }

  return config;
}

function createDbHandle(env: DatabaseEnv): DbHandle {
  const pool = new Pool(buildPoolConfig(env));
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });
  return { prisma, pool };
}

/**
 * Returns the process-wide Prisma client, creating it lazily on first use.
 * Keeping initialisation lazy means routes and builds that do not use the
 * database (such as `/api/health` and the Docker smoke test) never require
 * `DATABASE_URL` to be set.
 */
export function getDb(): PrismaClient {
  if (globalForDb.__sonophileDb === undefined) {
    globalForDb.__sonophileDb = createDbHandle(getDatabaseEnv());
  }
  return globalForDb.__sonophileDb.prisma;
}

/** Closes the active client and pool so tests start from a clean state. */
export async function resetDbForTests(): Promise<void> {
  const handle = globalForDb.__sonophileDb;
  globalForDb.__sonophileDb = undefined;
  if (handle === undefined) return;
  await handle.prisma.$disconnect();
  await handle.pool.end();
}
