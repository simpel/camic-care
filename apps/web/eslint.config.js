import { nextJsConfig } from "@repo/eslint-config/next-js";

/** @type {import("eslint").Linter.Config[]} */
export default [
  ...nextJsConfig,
  {
    // Build-time Node scripts, not app code. `scripts/embed-cues-if-preview.mjs`
    // runs under plain Node from the `build` script, so it legitimately uses
    // `process` and has none of the browser/Next globals the shared config
    // assumes. packages/db's equivalent (`seed-if-preview.mjs`) escapes this
    // only because that package has no lint script at all.
    files: ["scripts/**/*.mjs"],
    languageOptions: {
      globals: { process: "readonly", console: "readonly" },
    },
  },
];
