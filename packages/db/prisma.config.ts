import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Direct/unpooled connection — used by Prisma CLI for migrations.
    // Local dev and the neon_workflow GitHub Action set DIRECT_URL;
    // Vercel's native Neon integration instead sets DATABASE_URL_UNPOOLED.
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL_UNPOOLED,
  },
});
