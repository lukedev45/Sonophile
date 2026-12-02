import { afterEach, describe, expect, it } from "vitest";
import { buildPoolConfig, DB_POOL_MAX, getDb, resetDbForTests } from "./db";

afterEach(async () => {
  await resetDbForTests();
});

describe("buildPoolConfig", () => {
  it("uses a small connection pool of 5 connections", () => {
    expect(DB_POOL_MAX).toBe(5);
    const config = buildPoolConfig({
      DATABASE_URL: "postgresql://sonophile:pass@127.0.0.1:5432/sonophile",
    });
    expect(config.max).toBe(5);
    expect(config.connectionString).toBe(
      "postgresql://sonophile:pass@127.0.0.1:5432/sonophile",
    );
    expect(config.ssl).toBeUndefined();
  });

  it("enables strict TLS verification when a CA certificate bundle is supplied", () => {
    const fakePem =
      "-----BEGIN CERTIFICATE-----\nTEST\n-----END CERTIFICATE-----";
    const config = buildPoolConfig(
      {
        DATABASE_URL:
          "postgresql://app:pass@rds.internal:5432/sonophile?sslmode=verify-full&sslrootcert=/app/certs/rds-eu-north-1-bundle.pem",
        DATABASE_SSL_CA_PATH: "/app/certs/rds-eu-north-1-bundle.pem",
      },
      () => fakePem,
    );
    expect(config.ssl).toEqual({
      ca: fakePem,
      rejectUnauthorized: true,
    });
    // Query-string ssl flags are stripped so pg's ConnectionParameters does not
    // overwrite the explicit CA bundle with an empty ssl object.
    expect(config.connectionString).toBe(
      "postgresql://app:pass@rds.internal:5432/sonophile",
    );
  });
});

describe("getDb", () => {
  it("stays lazy: importing the module does not require DATABASE_URL, and calling getDb() without one fails clearly", () => {
    const previous = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    try {
      expect(() => getDb()).toThrow(/DATABASE_URL/);
    } finally {
      if (previous !== undefined) process.env.DATABASE_URL = previous;
    }
  });

  it("returns one client per process when called repeatedly", () => {
    const previous = process.env.DATABASE_URL;
    process.env.DATABASE_URL =
      "postgresql://sonophile:pass@127.0.0.1:5432/sonophile";
    try {
      const first = getDb();
      const second = getDb();
      expect(first).toBe(second);
    } finally {
      if (previous === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previous;
    }
  });
});
