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
    ],
  },
});
