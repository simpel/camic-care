"use server";

import { revalidatePath } from "next/cache";
import { seedTechniques } from "@repo/db/seed/techniques";
import { requireAdmin } from "@/lib/require-admin";

/**
 * Re-runs the techniques seed (packages/db/prisma/seed/techniques.ts)
 * against the live DB. It's an upsert keyed on `technique.name`, so this
 * overwrites every technique's fields (including any manual edits made via
 * /techniques/[slug]/edit) with the seed file's current values, and
 * replaces each technique's variables wholesale — it does not touch users,
 * check-ins, or chat history. Unlike `pnpm db:seed`'s full script, this
 * only reseeds techniques: no dev users, no schools/categories reset, no
 * NODE_ENV guard, since overwriting canonical technique copy is a normal
 * CMS "restore to defaults" action rather than dev-fixture seeding.
 */
export async function reseedTechniques() {
	await requireAdmin();

	await seedTechniques();

	revalidatePath("/admin/techniques");
	revalidatePath("/techniques/[slug]", "page");
	revalidatePath("/techniques/[slug]/edit", "page");
}
