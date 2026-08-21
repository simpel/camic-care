// Embeds technique cues on every Vercel preview deploy, after @repo/db's build
// has applied migrations and seeded the catalogue.
//
// This closes a gap that used to make semantic search silently dead in preview.
// @repo/db's build is `prisma generate && prisma migrate deploy &&
// seed-if-preview` — it creates the catalogue rows but has never embedded
// anything, and the bulk embed script was in no build chain at all. So every
// preview deployment came up with a fully seeded catalogue whose every vector
// was NULL, and `searchTechniques` correctly returned nothing at all. A seeded
// catalogue is not a searchable one until this has run.
//
// It lives here rather than beside seed-if-preview.mjs because of the dependency
// direction: embedding is a @repo/ai module, @repo/db has no dependency on
// @repo/ai (it runs the other way), and apps/web is the first package where both
// are in scope. Turbo's `build` depends on `^build`, so @repo/db's migrate+seed
// has already finished by the time this runs.
//
// Preview only, on purpose. Production's catalogue is embedded by the admin
// re-embed action or /api/cron/cue-embeddings, both of which are idempotent —
// a build is the wrong place to spend Gateway calls against production, and
// `migrate deploy` there runs against a database that is not reseeded anyway.
import { execSync } from "node:child_process";

if (process.env.VERCEL_ENV !== "preview") {
  console.log(`Skipping cue embedding (VERCEL_ENV=${process.env.VERCEL_ENV ?? "unset"}).`);
  process.exit(0);
}

// `--conditions react-server` is required, not stylistic: the embedding module
// starts with `import "server-only"`, whose default export throws unless that
// resolution condition is set. Next sets it, a bare `tsx` does not. Dropping the
// flag makes this fail on its first import — which is exactly how the previous
// embed script came to be permanently broken without anyone noticing.
console.log("VERCEL_ENV=preview — embedding technique cues.");
try {
  execSync("pnpm --filter @repo/ai exec tsx --conditions react-server scripts/embed-cues.ts", {
    stdio: "inherit",
    cwd: process.cwd(),
  });
} catch (error) {
  // Never fail the build over this. A preview whose cues aren't embedded still
  // deploys and is still usable — technique search comes back empty, which the
  // chat card already treats as a real answer (it offers a general session
  // regardless). Failing the build instead would turn a degraded preview into
  // no preview, and the nightly cron picks the catalogue up either way.
  console.error("Cue embedding failed; continuing so the preview still deploys.", error?.message ?? error);
}
