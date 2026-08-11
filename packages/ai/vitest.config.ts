import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Next's bundler resolves `server-only` to its no-op `empty.js` export
    // via the "react-server" condition (see the package's `exports` map).
    // Vitest doesn't run under that condition, so without this the marker
    // throws "cannot be imported from a Client Component" in every test
    // that transitively imports a file starting with `import "server-only"`.
    conditions: ["react-server"],
  },
  ssr: {
    resolve: {
      conditions: ["react-server"],
    },
  },
});
