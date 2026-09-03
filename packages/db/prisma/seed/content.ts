import { seedSchoolsAndAreas } from "./schools-and-areas";
import { seedTechniques } from "./techniques";
import { seedExercises } from "./exercises";
import { seedArticles } from "./articles";
import { seedDecisionLayer } from "./decision-layer";

/**
 * Everything a technique needs to be **complete**, in dependency order.
 *
 * One function rather than a list each caller assembles for itself, because that
 * list had already drifted twice: `prisma/seed/index.ts` and
 * `scripts/seed-content.ts` each had their own copy, and `seedExercises` was in
 * neither — it existed, was correct, and had no callers at all. The result was a
 * catalogue where `/library/exercises` was empty and `exercise_present` — one of
 * only four tools a session thread gets — could never present anything, while
 * its own tool description named four exercise slugs that weren't in the
 * database.
 *
 * Safe in any environment, including production. Every step either upserts
 * canonical content on a stable key (techniques on `name`, exercises on `slug`,
 * articles on `slug`) or is create-if-missing (the suggestion policy). None of
 * them touch user data, which is what separates this from
 * `prisma/seed/index.ts`'s dev-data seeders and their `NODE_ENV === "production"`
 * guard.
 *
 * **This does not embed cues.** A seeded catalogue is not a searchable one:
 * `seedTechniques` creates `TechniqueCue` rows with `embedding = NULL`, and
 * embedding lives in `@repo/ai`, which this package cannot import (the
 * dependency runs the other way). For a complete, searchable catalogue in one
 * command use `packages/ai/scripts/seed-content-and-embed.ts`. Getting this
 * wrong is what left every preview deployment serving a fully seeded catalogue
 * that returned no search results at all.
 */
export async function seedContent(): Promise<void> {
  // Techniques resolve their school and area by name, so taxonomy comes first.
  await seedSchoolsAndAreas();
  await seedTechniques();
  // Exercises link to techniques by slug, so they come after.
  await seedExercises();
  await seedArticles();
  // Create-if-missing: a nightly-tuned retrieval bar, and a learner someone
  // may have deliberately switched off, are both more current than these
  // defaults and must survive a reseed.
  await seedDecisionLayer();
}
