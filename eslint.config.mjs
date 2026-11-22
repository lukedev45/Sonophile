import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

const theoryImportMessage =
  "src/theory/ must stay pure TypeScript so it runs unchanged on client and server. Move this code out of src/theory/.";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,

  {
    files: ["src/theory/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            { name: "react", message: theoryImportMessage },
            { name: "react-dom", message: theoryImportMessage },
            { name: "next", message: theoryImportMessage },
            { name: "tone", message: theoryImportMessage },
          ],
          patterns: [
            {
              group: ["react/*", "react-dom/*", "next/*", "@next/*", "tone/*"],
              message: theoryImportMessage,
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
