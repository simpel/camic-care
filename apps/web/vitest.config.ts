import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    alias: {
      // Mirrors the `@/*` path alias from tsconfig.json, which Vitest doesn't
      // read on its own.
      "@": fileURLToPath(new URL("./", import.meta.url)),
    },
  },
  oxc: { jsx: { runtime: "automatic" } },
  test: {
    // Route handlers and plain modules, never the app's React components, which
    // are covered by typechecking and the build. The one exception is the main
    // chat's reply library: it is a contract with the prompt, and what breaks is
    // whether a stored reply still draws.
    //
    // `src/features/checkout/` mirrors `app/checkout/` the same way
    // `src/features/api/` mirrors `app/api/` — `/checkout/return` is a route
    // handler like any other, it just doesn't live under `app/api`.
    include: [
      "src/features/api/**/*.test.ts",
      "src/features/checkout/**/*.test.ts",
      "lib/**/*.test.ts",
      // Validation schemas anywhere under src/features/. Deliberately narrowed
      // to `schema.test.ts` rather than the whole feature tree: these are pure
      // zod modules with no React in them, and keeping the glob this tight is
      // what stops it becoming a component-testing entry point by accident.
      "src/features/**/schema.test.ts",
      "src/features/chat/**/*.test.{ts,tsx}",
      "src/features/sessions/**/*.test.ts",
    ],
  },
});
