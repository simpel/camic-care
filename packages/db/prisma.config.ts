import { config as loadDotenv } from "dotenv";
import { defineConfig } from "prisma/config";

/**
 * Which database the Prisma CLI acts on — and, deliberately, a line of output
 * saying so.
 *
 * The hazard this addresses: `dotenv/config` loads `packages/db/.env` on import,
 * so any `db:migrate`, `db:reset` or `build` run from this package silently
 * targets whatever that file points at, on any branch, with no confirmation.
 * dotenv doesn't override variables already in the environment, so an explicit
 * `DIRECT_URL=…` on the command line still wins — the danger is the case where
 * you pass nothing and the file quietly answers for you. That has already caused
 * one production scare in this repo.
 *
 * The guard is visibility rather than refusal. A hard block would need to guess
 * which hosts are production, and guessing wrong either breaks the legitimate CI
 * path (which sets the URL explicitly and must be able to migrate) or gives false
 * confidence. Printing the resolved host and where it came from is something a
 * human can actually act on, and it can't break anything.
 */

// Captured before dotenv runs, so "came from the environment" stays distinguishable
// from "came from the .env file".
const fromEnvironment = Boolean(process.env.DIRECT_URL ?? process.env.DATABASE_URL_UNPOOLED);

// `dotenv`'s callable form rather than `import "dotenv/config"` so this ordering
// works with a static import: a top-level `await import` makes the config module
// async, and a Prisma config that every migration depends on is the wrong place
// to take that risk for no benefit. Same behaviour either way — dotenv only
// fills in variables that aren't already set, so an explicit one on the command
// line always wins.
loadDotenv();

const url = process.env.DIRECT_URL ?? process.env.DATABASE_URL_UNPOOLED;

/** Host and database only — never the credentials. */
function describe(target: string | undefined): string {
  if (!target) return "(unset)";
  const match = target.match(/@([^/?]+)\/([^?]+)/);
  return match ? `${match[1]}/${match[2]}` : "(unparseable)";
}

if (url) {
  const source = fromEnvironment ? "environment" : "packages/db/.env";
  console.log(`[prisma] target: ${describe(url)} (from ${source})`);
  if (!fromEnvironment) {
    console.log(
      "[prisma] No DIRECT_URL in the environment, so the .env file chose this target. " +
        "Pass DIRECT_URL explicitly when you mean a specific database.",
    );
  }
}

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
    url,
  },
});
