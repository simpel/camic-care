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
      // Named individually, same reasoning as the `schema.test.ts` narrowing
      // above: these are the pure, non-React modules under `src/features/chat/`
      // (transcript serialization, error-code mapping), and listing them one by
      // one is what keeps this from widening into a component-testing glob.
      //
      // Both `chat-errors.test.ts` and `src/actions/goals.test.ts` below were
      // written, committed, and then never run — no glob matched them, and a
      // test suite that silently collects nothing reports success. Anything
      // added here needs a matching entry, or it is decoration.
      "src/features/chat/session-debug.test.ts",
      "src/features/chat/chat-errors.test.ts",
      // Server actions are route handlers by another name — same public HTTP
      // surface, same need for their auth and validation to be covered.
      "src/actions/**/*.test.ts",
    ],
  },
});
