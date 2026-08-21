"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@repo/db";
import { requireAdmin } from "@/lib/require-admin";

const EDITABLE_TEXT_FIELDS = [
  "description",
  "prompt",
  "evidenceSource",
  "indications",
  "contraindications",
  "tagline",
  "benefitSummary",
  "bestForSummary",
  "safetyNote",
  "differentiator",
  "imagePrompt",
] as const;

function revalidateTechniquePaths(slug: string, id: string) {
  revalidatePath(`/library/techniques/${slug}`);
  revalidatePath("/library/techniques");
  revalidatePath("/admin/content");
  revalidatePath(`/admin/content/technique/${id}`);
  revalidatePath(`/admin/content/technique/${id}/preview`);
}

// No embedding regeneration here any more, and that's a simplification rather
// than a loss. This used to recompute the technique's single vector whenever
// `description` or `triggerExamples` changed, because both fed the text that
// vector was built from. Retrieval now embeds `TechniqueCue` rows instead, and
// none of the fields editable on this form feed a cue's text — so editing the
// description no longer has any bearing on what search matches.
//
// Cue text is edited on its own surface, and embedded by
// `@repo/ai`'s `embedStaleCues` via `/api/cron/cue-embeddings`, the preview
// build step, or the admin re-embed action.

export async function updateTechniqueField(techniqueId: string, field: string, value: string) {
  await requireAdmin();

  if (!EDITABLE_TEXT_FIELDS.includes(field as (typeof EDITABLE_TEXT_FIELDS)[number])) {
    throw new Error(`Field ${field} is not editable`);
  }

  const technique = await prisma.technique.update({
    where: { id: techniqueId },
    data: { [field]: value },
  });

  revalidateTechniquePaths(technique.slug, technique.id);
}
