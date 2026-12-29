import { defineConfig } from "prisma/config";

// Without a database address, use the local one. The Docker image doesn't have the file and always sets the address.
if (!process.env.DATABASE_URL && !process.env.CI) process.loadEnvFile(new URL("../../local.env", import.meta.url));

export default defineConfig({
  schema: "prisma/schema",
  migrations: { path: "prisma/migrations" },
  // Generating the client needs no database, so a missing URL must not stop an install.
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
