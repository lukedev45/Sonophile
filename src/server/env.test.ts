import { describe, expect, it } from "vitest";
import { isAuthConfigured, parseAuthEnv, parseDatabaseEnv } from "./env";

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

describe("parseAuthEnv", () => {
  const validSecret = "a-very-long-random-secret-at-least-32-chars";

  it("parses required auth variables with optional Google and SES providers", () => {
    const result = parseAuthEnv({
      BETTER_AUTH_SECRET: validSecret,
      BETTER_AUTH_URL: "https://sonophile.co.uk",
      GOOGLE_CLIENT_ID: "cid.apps.googleusercontent.com",
      GOOGLE_CLIENT_SECRET: "csecret",
      SES_FROM_ADDRESS: "noreply@sonophile.co.uk",
      AWS_REGION: "eu-north-1",
    });

    expect(result).toEqual({
      BETTER_AUTH_SECRET: validSecret,
      BETTER_AUTH_URL: "https://sonophile.co.uk",
      GOOGLE_CLIENT_ID: "cid.apps.googleusercontent.com",
      GOOGLE_CLIENT_SECRET: "csecret",
      SES_FROM_ADDRESS: "noreply@sonophile.co.uk",
      AWS_REGION: "eu-north-1",
    });
  });

  it("defaults AWS_REGION to eu-north-1 and allows omitting Google and SES", () => {
    const result = parseAuthEnv({
      BETTER_AUTH_SECRET: validSecret,
      BETTER_AUTH_URL: "http://localhost:3000",
    });
    expect(result.AWS_REGION).toBe("eu-north-1");
    expect(result.GOOGLE_CLIENT_ID).toBeUndefined();
    expect(result.SES_FROM_ADDRESS).toBeUndefined();
  });

  it("rejects short BETTER_AUTH_SECRET without echoing its value", () => {
    const shortSecret = "too-short-secret";
    let caught: unknown;
    try {
      parseAuthEnv({
        BETTER_AUTH_SECRET: shortSecret,
        BETTER_AUTH_URL: "https://sonophile.co.uk",
      });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(Error);
    const message = (caught as Error).message;
    expect(message).toContain("BETTER_AUTH_SECRET");
    expect(message).not.toContain(shortSecret);
  });

  it("rejects half-configured Google credentials and invalid URLs", () => {
    expect(() =>
      parseAuthEnv({
        BETTER_AUTH_SECRET: validSecret,
        BETTER_AUTH_URL: "https://sonophile.co.uk",
        GOOGLE_CLIENT_ID: "only-id-no-secret",
      }),
    ).toThrow(/GOOGLE_CLIENT/);

    expect(() =>
      parseAuthEnv({
        BETTER_AUTH_SECRET: validSecret,
        BETTER_AUTH_URL: "ftp://sonophile.co.uk",
      }),
    ).toThrow(/BETTER_AUTH_URL/);
  });

  it("reports whether auth is configured from env", () => {
    expect(isAuthConfigured({})).toBe(false);
    expect(
      isAuthConfigured({
        DATABASE_URL: "postgresql://u:p@127.0.0.1:5432/db",
        BETTER_AUTH_SECRET: validSecret,
        BETTER_AUTH_URL: "http://localhost:3000",
      }),
    ).toBe(true);
  });
});
