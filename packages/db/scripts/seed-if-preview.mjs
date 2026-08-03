// Runs the full db seed on every Vercel preview deploy only. Preview gets a
// fresh Neon branch cloned from production per deployment (see apps/web's
// CLAUDE.md), so without this each preview would have migrations applied
// but no schools/areas/techniques catalog content or dev/demo data.
// Production never reaches this: prisma/seed/index.ts's own guard throws
// if VERCEL_ENV === "production", so this stays a belt-and-suspenders skip.
import { execSync } from "node:child_process";

if (process.env.VERCEL_ENV === "preview") {
  console.log("VERCEL_ENV=preview — running db seed.");
  execSync("tsx prisma/seed/index.ts", { stdio: "inherit" });
} else {
  console.log(`Skipping db seed (VERCEL_ENV=${process.env.VERCEL_ENV ?? "unset"}).`);
}
