import { defineConfig } from "vitest/config";

/** The tests use a database of their own, made from the migrations: `pnpm db:up` starts the server it lives on. */
const server = process.env.TEST_DATABASE_SERVER ?? "postgresql://postgres:postgres@localhost:5434";

export default defineConfig({
  test: {
    include: ["*.test.ts", "{apps,packages}/**/*.test.ts"],
    globalSetup: "./vitest.setup.ts",
    env: {
      DATABASE_URL: `${server}/camic_care_test`,
      API_URL: "http://localhost:3900",
      MCP_URL: "http://localhost:3901/mcp",
      SITE_URL: "http://localhost:3902",
      BETTER_AUTH_SECRET: "tests-only-not-a-real-secret-0000000000",
      THIRD_PARTY_EMAILS: "allowed@example.com",
      ADMIN_EMAILS: "admin@example.com",
      INVITE_URL: "https://example.com/try",
      RESEND_API_KEY: "",
      OPENAI_API_KEY: "",
      SENTRY_DSN: "",
    },
  },
});
