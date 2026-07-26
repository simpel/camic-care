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
    // Route handlers only — the app's React components are covered by
    // typechecking and the build, and pulling them in here would drag the
    // whole Next runtime into the test environment.
    include: ["app/api/**/*.test.ts"],
  },
});
