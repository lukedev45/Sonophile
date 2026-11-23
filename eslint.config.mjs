import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

const theoryImportMessage =
  "src/theory/ has no dependencies and imports nothing from outside itself, so it runs unchanged on client and server. Import only from files beside this one (./name).";

const theoryTestImportMessage =
  "Tests in src/theory/ may import files beside them (./name), vitest and fast-check, and nothing else.";

const tonalImportMessage =
  "tonal is a dev-only cross-check (test/crosscheck/). The music theory in src/ is written in-house.";

const toneStaticImportMessage =
  "Load Tone.js only with import(\"tone\") inside the player's load step (src/audio/tone-adapter.ts), so it is never in a page's initial JavaScript and never runs on the server. Type-only imports are fine.";

const toneOutsideAudioMessage =
  "Only src/audio/ uses Tone.js. Play sound through a Player from @/audio.";

// A specifier is allowed in src/theory/ only if it names a file in the same
// folder: "./" then one path segment that is not "." or "..". Everything else
// is banned: packages, node: built-ins, the @/ alias, and any path that
// climbs out with "../".
const notASiblingFile = String.raw`^(?!\./(?!\.\.?$)[^/]+$)`;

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
  // its own, stricter rule below, which bans every import() anyway.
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
      // import() and import("x").Type are not import declarations, so the rule
      // above does not see them.
      "no-restricted-syntax": [
        "error",
        { selector: "ImportExpression", message: theoryImportMessage },
        { selector: "TSImportType", message: theoryImportMessage },
      ],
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

  // Last, so it switches off every formatting rule above that would fight Prettier.
  prettier,

  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
