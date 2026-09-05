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
  test: {
    // Route handlers and the plain modules under lib/ — never the app's React
    // components, which are covered by typechecking and the build and would
    // drag the whole Next runtime into the test environment.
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
      // Named one file at a time, for the same reason the line above is
      // narrowed to `schema.test.ts`: `session-kickoff.ts` is a pure module
      // (a constant and a predicate over a message, no React), and listing it
      // explicitly keeps this from becoming a component-testing entry point
      // by the back door.
      "src/features/chat/session-kickoff.test.ts",
      "src/features/chat/session-debug.test.ts",
    ],
  },
});
