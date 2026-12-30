import { existsSync } from "node:fs";
import { join } from "node:path";
import type { NextConfig } from "next";

const root = join(import.meta.dirname, "../..");

// The other services get these from Node's --env-file, which Next.js can't be started with. The first one wins.
if (process.env.NODE_ENV === "development") {
  for (const file of [".env", "local.env"]) if (existsSync(join(root, file))) process.loadEnvFile(join(root, file));
}

const config: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: root,
  poweredByHeader: false,
  // Our instructions for agents are in the repository root.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // `pnpm check` does this, for the whole repository.
  typescript: { ignoreBuildErrors: true },
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Strict-Transport-Security", value: "max-age=31536000" },
      ],
    },
  ],
};

export default config;
