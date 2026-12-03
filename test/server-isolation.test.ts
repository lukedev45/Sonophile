import { ESLint } from "eslint";
import { beforeAll, describe, expect, it } from "vitest";

// Proves that ESLint enforces the Phase 4 server boundary: pure modules,
// client components and browser modules cannot import src/server/ or database
// drivers, while route handlers and server components can import @/server/*.
const eslint = new ESLint();

async function lintErrors(code: string, filePath: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  if (!result) return [];
  return result.messages
    .filter((message) => message.severity === 2)
    .map((message) => `${message.ruleId ?? "unknown"}: ${message.message}`);
}

describe("server code isolation (ESLint)", () => {
  // Loading eslint-config-next + typescript-eslint once under full parallel
  // test load can exceed Vitest's 5 s default test timeout; warm it up first.
  beforeAll(async () => {
    await eslint.calculateConfigForFile("src/app/page.tsx");
  }, 20_000);
  it("blocks a client component from importing @/server/db", async () => {
    const errors = await lintErrors(
      '"use client";\nimport { getDb } from "@/server/db";\nexport function Widget() { return String(typeof getDb); }\n',
      "src/app/practice/widget.tsx",
    );
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.join("\n")).toContain("src/server/");
  });

  it("blocks a 'use client' page.tsx from importing @/server/db", async () => {
    const errors = await lintErrors(
      '"use client";\nimport { getDb } from "@/server/db";\nexport default function Page() { return String(typeof getDb); }\n',
      "src/app/example/page.tsx",
    );
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.join("\n")).toContain("Client");
  });

  it("blocks src/progress/ from importing @/server/db", async () => {
    const errors = await lintErrors(
      'import { getDb } from "@/server/db";\nexport const fn = getDb;\n',
      "src/progress/bad.ts",
    );
    expect(errors.length).toBeGreaterThan(0);
  });

  it("blocks src/audio/ from importing @/server/db or pg", async () => {
    const serverErrors = await lintErrors(
      'import { getDb } from "@/server/db";\nexport const fn = getDb;\n',
      "src/audio/bad.ts",
    );
    const pgErrors = await lintErrors(
      'import { Pool } from "pg";\nexport const p = Pool;\n',
      "src/audio/bad.ts",
    );
    expect(serverErrors.length).toBeGreaterThan(0);
    expect(pgErrors.length).toBeGreaterThan(0);
  });

  it("blocks pure folders (src/theory/, src/exercises/ and src/learning/) from importing @/server/db", async () => {
    const theoryErrors = await lintErrors(
      'import { getDb } from "@/server/db";\nexport const fn = getDb;\n',
      "src/theory/bad.ts",
    );
    const exerciseErrors = await lintErrors(
      'import { getDb } from "@/server/db";\nexport const fn = getDb;\n',
      "src/exercises/bad.ts",
    );
    const learningErrors = await lintErrors(
      'import { getDb } from "@/server/db";\nexport const fn = getDb;\n',
      "src/learning/bad.ts",
    );
    expect(theoryErrors.length).toBeGreaterThan(0);
    expect(exerciseErrors.length).toBeGreaterThan(0);
    expect(learningErrors.length).toBeGreaterThan(0);
  });

  it("enforces pure-module import and determinism rules in src/learning/", async () => {
    const bannedImports = await lintErrors(
      'import React from "react";\nimport { openGuestStore } from "@/progress";\nimport { createTonePlayer } from "@/audio";\nimport { LEVELS } from "@/exercises/levels";\nexport const x = [React, openGuestStore, createTonePlayer, LEVELS];\n',
      "src/learning/bad-imports.ts",
    );
    const bannedGlobals = await lintErrors(
      "export const now = () => new Date().toISOString();\nexport const tz = () => Intl.DateTimeFormat().resolvedOptions().timeZone;\nexport const r = () => Math.random();\n",
      "src/learning/bad-globals.ts",
    );
    const allowedImports = await lintErrors(
      'import { SKILLS } from "@/exercises";\nimport { createRandom } from "@/theory";\nexport const ok = [SKILLS.length, createRandom(1).next()];\n',
      "src/learning/good.ts",
    );
    expect(bannedImports.length).toBeGreaterThanOrEqual(4);
    expect(bannedGlobals.length).toBeGreaterThanOrEqual(3);
    expect(allowedImports).toEqual([]);
  });

  it("blocks direct pg or Prisma imports in route handlers (must go through src/server/)", async () => {
    const errors = await lintErrors(
      'import { Pool } from "pg";\nexport async function GET() { return Response.json({ ok: Boolean(Pool) }); }\n',
      "src/app/api/example/route.ts",
    );
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.join("\n")).toContain("src/server/");
  });

  it("allows route handlers and server pages to import @/server/db", async () => {
    const routeErrors = await lintErrors(
      'import { getDb } from "@/server/db";\nexport async function GET() { return Response.json({ ok: Boolean(getDb) }); }\n',
      "src/app/api/example/route.ts",
    );
    const pageErrors = await lintErrors(
      'import { getDb } from "@/server/db";\nexport default function Page() { return String(typeof getDb); }\n',
      "src/app/example/page.tsx",
    );
    expect(routeErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  it("blocks server better-auth imports outside src/server/ while allowing better-auth/react in client code", async () => {
    const serverAuthErrors = await lintErrors(
      'import { betterAuth } from "better-auth";\nexport const a = betterAuth;\n',
      "src/app/sign-in/bad.tsx",
    );
    const clientAuthErrors = await lintErrors(
      '"use client";\nimport { createAuthClient } from "better-auth/react";\nexport const client = createAuthClient();\n',
      "src/app/auth-client.ts",
    );
    expect(serverAuthErrors.length).toBeGreaterThan(0);
    expect(clientAuthErrors).toEqual([]);
  });
});
