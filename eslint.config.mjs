import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

const theoryImportMessage =
  "src/theory/ has no dependencies and imports nothing from outside itself, so it runs unchanged on client and server. Import only from files beside this one (./name).";

const theoryTestImportMessage =
  "Tests in src/theory/ may import files beside them (./name), vitest and fast-check, and nothing else.";

const exercisesImportMessage =
  "src/exercises/ is pure TypeScript that the server will reuse, so it may import only files beside this one (./name) and the theory module's public API (@/theory).";

const exercisesTestImportMessage =
  "Tests in src/exercises/ may import files beside them (./name), @/theory, vitest and fast-check, and nothing else.";

const learningImportMessage =
  "src/learning/ is pure TypeScript shared by browser and server, so it may import only files beside this one (./name), @/exercises and @/theory.";

const learningTestImportMessage =
  "Tests in src/learning/ may import files beside them (./name), @/exercises, @/theory, vitest and fast-check, and nothing else.";

const tonalImportMessage =
  "tonal is a dev-only cross-check (test/crosscheck/). The music theory in src/ is written in-house.";

const toneStaticImportMessage =
  "Load Tone.js only with import(\"tone\") inside the player's load step (src/audio/tone-adapter.ts), so it is never in a page's initial JavaScript and never runs on the server. Type-only imports are fine.";

const toneOutsideAudioMessage =
  "Only src/audio/ uses Tone.js. Play sound through a Player from @/audio.";

const serverOnlyPackageMessage =
  "Database drivers, Prisma and server-only SDKs belong in src/server/ only. Expose a focused function from src/server/ instead.";

const serverImportOutsideBoundaryMessage =
  "src/server/ may only be imported by Next.js route handlers (route.ts) and Server Components (page.tsx, layout.tsx), never by client components or shared/pure folders.";

const clientComponentServerImportMessage =
  'Client Components ("use client") cannot import from src/server/. Call an API route or pass data from a Server Component instead.';

const serverOnlyPackages = [
  { name: "pg", message: serverOnlyPackageMessage },
  { name: "@prisma/client", message: serverOnlyPackageMessage },
  { name: "@prisma/adapter-pg", message: serverOnlyPackageMessage },
  { name: "prisma", message: serverOnlyPackageMessage },
  { name: "server-only", message: serverOnlyPackageMessage },
  { name: "better-auth", message: serverOnlyPackageMessage },
];

const serverOnlyPackagePatterns = [
  { group: ["pg/*"], message: serverOnlyPackageMessage },
  { group: ["@prisma/*"], message: serverOnlyPackageMessage },
  { group: ["prisma/*"], message: serverOnlyPackageMessage },
  { group: ["@aws-sdk/*"], message: serverOnlyPackageMessage },
  {
    group: [
      "better-auth/adapters/*",
      "better-auth/plugins",
      "better-auth/plugins/*",
      "better-auth/next-js",
      "better-auth/db",
      "better-auth/db/*",
      "better-auth/node",
      "better-auth/cookies",
      "better-auth/cookies/*",
    ],
    message: serverOnlyPackageMessage,
  },
];

const serverModulePatterns = [
  {
    group: ["@/server", "@/server/*", "**/server", "**/server/*"],
    message: serverImportOutsideBoundaryMessage,
  },
];

const determinismMessage =
  "src/theory/, src/exercises/ and src/learning/ must give the same result in every browser and in Node: questions are regenerated and progress is re-derived on the server. Use integer arithmetic and createRandom(seed) instead, and take dates and times as arguments.";

// Math functions whose results may differ in the last bit between JavaScript
// engines (the standard does not require them to be correctly rounded), plus
// the unseeded random generator. Math.abs, floor, max, min, sign and imul are
// exact, so they stay allowed.
const inexactMath = [
  "random",
  "pow",
  "exp",
  "expm1",
  "log",
  "log1p",
  "log2",
  "log10",
  "sin",
  "cos",
  "tan",
  "asin",
  "acos",
  "atan",
  "atan2",
  "sinh",
  "cosh",
  "tanh",
  "asinh",
  "acosh",
  "atanh",
  "cbrt",
  "hypot",
].map((property) => ({
  object: "Math",
  property,
  message: determinismMessage,
}));

// A specifier is allowed in src/theory/ only if it names a file in the same
// folder: "./" then one path segment that is not "." or "..". Everything else
// is banned: packages, node: built-ins, the @/ alias, and any path that
// climbs out with "../".
const notASiblingFile = String.raw`^(?!\./(?!\.\.?$)[^/]+$)`;

// The same for src/exercises/, which may also import the theory module's
// public API, and nothing deeper inside it.
const notASiblingFileOrTheory = String.raw`^(?!(\./(?!\.\.?$)[^/]+|@/theory)$)`;

// The same for src/learning/, which may also import the public APIs of
// @/exercises and @/theory, and nothing deeper inside them.
const notASiblingFileOrPureCore = String.raw`^(?!(\./(?!\.\.?$)[^/]+|@/theory|@/exercises)$)`;

// Rules for the pure modules (src/theory/, src/exercises/ and src/learning/):
// no import() and no import("x").Type, which the import rules do not see, plus
// everything that could make the same inputs give different results in
// different JavaScript engines, locales, time zones or at different times.
function pureModuleRules(importMessage) {
  return {
    "no-restricted-syntax": [
      "error",
      { selector: "ImportExpression", message: importMessage },
      { selector: "TSImportType", message: importMessage },
      // ** is Math.pow under another name.
      {
        selector: "BinaryExpression[operator='**']",
        message: determinismMessage,
      },
      {
        selector: "AssignmentExpression[operator='**=']",
        message: determinismMessage,
      },
    ],
    "no-restricted-properties": ["error", ...inexactMath],
    // The clock, host locale/time zone and other sources of randomness: the
    // caller supplies seeds and boundary-computed local dates.
    "no-restricted-globals": [
      "error",
      ...["Date", "Intl", "performance", "crypto"].map((name) => ({
        name,
        message: determinismMessage,
      })),
    ],
  };
}

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,

  {
    files: ["src/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [{ name: "tonal", message: tonalImportMessage }],
          patterns: [{ group: ["@tonaljs/*"], message: tonalImportMessage }],
        },
      ],
      // A static import of Tone.js would put it in the bundle of every page
      // that reaches that module. The TypeScript version of the rule is used
      // because it can allow type-only imports.
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "tone",
              message: toneStaticImportMessage,
              allowTypeImports: true,
            },
          ],
          patterns: [
            {
              group: ["tone/*"],
              message: toneStaticImportMessage,
              allowTypeImports: true,
            },
          ],
        },
      ],
    },
  },

  // Even a dynamic import("tone") belongs in src/audio/ only. src/theory/ has
  // its own, stricter rule below, which bans every import() anyway. Also block
  // any "use client" module (including a page.tsx or layout.tsx marked as a
  // client component) from importing src/server/.
  {
    files: ["src/**"],
    ignores: ["src/audio/**", "src/theory/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "ImportExpression[source.value=/^tone(\\/|$)/]",
          message: toneOutsideAudioMessage,
        },
        {
          selector:
            'Program:has(ExpressionStatement[directive="use client"]) ImportDeclaration[source.value=/^(@\\/server|\\.{1,2}\\/.*server)(\\/|$)/]',
          message: clientComponentServerImportMessage,
        },
        {
          selector:
            'Program:has(ExpressionStatement[directive="use client"]) ImportExpression[source.value=/^(@\\/server|\\.{1,2}\\/.*server)(\\/|$)/]',
          message: clientComponentServerImportMessage,
        },
      ],
    },
  },

  // Direct database drivers and Prisma stay inside src/server/ only, even for
  // route handlers and Server Components.
  {
    files: ["src/**"],
    ignores: ["src/server/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            { name: "tonal", message: tonalImportMessage },
            ...serverOnlyPackages,
          ],
          patterns: [
            { group: ["@tonaljs/*"], message: tonalImportMessage },
            ...serverOnlyPackagePatterns,
          ],
        },
      ],
    },
  },

  // Only route handlers and Server Components (page.tsx, layout.tsx) may
  // import src/server/. Client components and browser/shared folders cannot.
  {
    files: ["src/**"],
    ignores: [
      "src/server/**",
      "src/app/**/route.ts",
      "src/app/**/page.tsx",
      "src/app/**/layout.tsx",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            { name: "tonal", message: tonalImportMessage },
            ...serverOnlyPackages,
          ],
          patterns: [
            { group: ["@tonaljs/*"], message: tonalImportMessage },
            ...serverOnlyPackagePatterns,
            ...serverModulePatterns,
          ],
        },
      ],
    },
  },

  // Overrides the src/** rule above for these files; the pattern here bans
  // tonal too.
  {
    files: ["src/theory/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [{ regex: notASiblingFile, message: theoryImportMessage }],
        },
      ],
      ...pureModuleRules(theoryImportMessage),
    },
  },

  {
    files: ["src/theory/**/*.test.ts", "src/theory/**/*.testutil.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: String.raw`^(?!(\./(?!\.\.?$)[^/]+|vitest|fast-check)$)`,
              message: theoryTestImportMessage,
            },
          ],
        },
      ],
    },
  },

  // Overrides the src/** rules above for these files, as for src/theory/; the
  // pattern here bans tonal and Tone.js too.
  {
    files: ["src/exercises/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { regex: notASiblingFileOrTheory, message: exercisesImportMessage },
          ],
        },
      ],
      ...pureModuleRules(exercisesImportMessage),
    },
  },

  {
    files: ["src/exercises/**/*.test.ts", "src/exercises/**/*.testutil.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: String.raw`^(?!(\./(?!\.\.?$)[^/]+|@/theory|vitest|fast-check)$)`,
              message: exercisesTestImportMessage,
            },
          ],
        },
      ],
    },
  },

  // Overrides the src/** rules above for src/learning/, matching src/exercises/
  // while also allowing the exercises module's public API (@/exercises).
  {
    files: ["src/learning/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: notASiblingFileOrPureCore,
              message: learningImportMessage,
            },
          ],
        },
      ],
      ...pureModuleRules(learningImportMessage),
    },
  },

  {
    files: ["src/learning/**/*.test.ts", "src/learning/**/*.testutil.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: String.raw`^(?!(\./(?!\.\.?$)[^/]+|@/theory|@/exercises|vitest|fast-check)$)`,
              message: learningTestImportMessage,
            },
          ],
        },
      ],
    },
  },

  // Last, so it switches off every formatting rule above that would fight Prettier.
  prettier,

  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    "next-env.d.ts",
    "src/server/generated/**",
  ]),
]);

export default eslintConfig;
