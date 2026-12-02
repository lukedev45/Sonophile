import { describe, expect, it } from "vitest";
import { parseDatabaseEnv } from "./env";

describe("parseDatabaseEnv", () => {
  it("parses a postgresql:// connection URL", () => {
    const result = parseDatabaseEnv({
      DATABASE_URL: "postgresql://sonophile:pass@127.0.0.1:5432/sonophile",
    });
    expect(result).toEqual({
      DATABASE_URL: "postgresql://sonophile:pass@127.0.0.1:5432/sonophile",
      DATABASE_SSL_CA_PATH: undefined,
    });
  });

  it("accepts postgres:// scheme and an optional CA bundle path", () => {
    const result = parseDatabaseEnv({
      DATABASE_URL: "postgres://sonophile:pass@db.example.internal:5432/app",
      DATABASE_SSL_CA_PATH: "/app/certs/rds-eu-north-1-bundle.pem",
    });
    expect(result).toEqual({
      DATABASE_URL: "postgres://sonophile:pass@db.example.internal:5432/app",
      DATABASE_SSL_CA_PATH: "/app/certs/rds-eu-north-1-bundle.pem",
    });
  });

  it("treats an empty DATABASE_SSL_CA_PATH as unset", () => {
    const result = parseDatabaseEnv({
      DATABASE_URL: "postgresql://sonophile:pass@127.0.0.1:5432/sonophile",
      DATABASE_SSL_CA_PATH: "",
    });
    expect(result.DATABASE_SSL_CA_PATH).toBeUndefined();
  });

  it("rejects a missing DATABASE_URL", () => {
    expect(() => parseDatabaseEnv({})).toThrow(/DATABASE_URL/);
  });

  it("rejects a non-postgres URL without echoing credentials in the error message", () => {
    const secretUrl = "mysql://user:super-secret-password@host:3306/db";
    let caught: unknown;
    try {
      parseDatabaseEnv({ DATABASE_URL: secretUrl });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(Error);
    const message = (caught as Error).message;
    expect(message).toContain("DATABASE_URL");
    expect(message).not.toContain("super-secret-password");
  });
});
