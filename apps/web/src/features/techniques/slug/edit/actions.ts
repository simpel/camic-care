"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@repo/db";
import { embedAndSaveTechnique, techniqueEmbeddingSourceHash } from "@repo/ai/technique-embedding";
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
  "imagePrompt",
] as const;

function revalidateTechniquePaths(slug: string, id: string) {
  revalidatePath(`/library/techniques/${slug}`);
  revalidatePath("/library/techniques");
  revalidatePath("/admin/content");
  revalidatePath(`/admin/content/technique/${id}`);
  revalidatePath(`/admin/content/technique/${id}/preview`);
}

/**
 * Recomputes the embedding only when the text it's derived from (name +
 * description + triggerExamples — see `techniqueEmbeddingText`) actually
 * changed, via the stored `embeddingSourceHash`. Best-effort: an admin save
 * must succeed even if the embedding call fails or the AI Gateway is down,
 * so this never throws — a technique that falls behind here just keeps
 * matching on its last-known embedding until the next successful save (or a
 * manual `embed-techniques.ts --force` run).
 */
async function maybeRegenerateEmbedding(technique: {
  id: string;
  name: string;
  description: string;
  triggerExamples: string[];
  embeddingSourceHash: string | null;
}) {
  if (techniqueEmbeddingSourceHash(technique) === technique.embeddingSourceHash) return;
  try {
    await embedAndSaveTechnique(technique);
  } catch (err) {
    console.error(`[admin] failed to regenerate embedding for technique ${technique.id}`, err);
  }
}

export async function updateTechniqueField(techniqueId: string, field: string, value: string) {
  await requireAdmin();

  if (!EDITABLE_TEXT_FIELDS.includes(field as (typeof EDITABLE_TEXT_FIELDS)[number])) {
    throw new Error(`Field ${field} is not editable`);
  }

  const technique = await prisma.technique.update({
    where: { id: techniqueId },
    data: { [field]: value },
  });

  // Only `description` feeds the embedding text among the editable fields
  // above (see techniqueEmbeddingText) — everything else (prompt, safety
  // note, etc.) is real content but not part of what search matches on.
  if (field === "description") {
    await maybeRegenerateEmbedding(technique);
  }

  revalidateTechniquePaths(technique.slug, technique.id);
}

export async function updateTriggerExamples(techniqueId: string, value: string[]) {
  await requireAdmin();

  const triggerExamples = value.map((line) => line.trim()).filter(Boolean);

  const technique = await prisma.technique.update({
    where: { id: techniqueId },
    data: { triggerExamples },
  });

  await maybeRegenerateEmbedding(technique);

  revalidateTechniquePaths(technique.slug, technique.id);
}
