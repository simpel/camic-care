"use server";

import { revalidatePath } from "next/cache";
import { prisma, type RelationKind } from "@repo/db";
import { requireAdmin } from "@/lib/require-admin";
import {
  techniqueFacetPatchSchema,
  type TechniqueFacetPatch,
} from "./schema";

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

/**
 * The matching facets.
 *
 * A separate, typed action rather than more entries in `EDITABLE_TEXT_FIELDS`
 * because `updateTechniqueField`'s `{ [field]: value }` shape can only carry
 * strings — the same reason `updateArticleReadMinutes` exists as its own action
 * for one `Int`. Rather than one action per column, this takes a validated patch:
 * intensity and duration are *pairs* whose invariant (min <= max) can't be
 * checked one field at a time.
 */
export async function updateTechniqueFacets(
  techniqueId: string,
  patch: TechniqueFacetPatch,
) {
  await requireAdmin();

  const parsed = techniqueFacetPatchSchema.safeParse(patch);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Invalid facet value");
  }

  const technique = await prisma.technique.update({
    where: { id: techniqueId },
    data: parsed.data,
  });

  // `/admin/suggestions` reads `proactiveTier` when it filters a proactive
  // search, and `/admin/cues` groups by technique — both go stale on a facet
  // change.
  revalidatePath("/admin/cues");
  revalidatePath("/admin/suggestions");
  revalidateTechniquePaths(technique.slug, technique.id);
}

/**
 * Adds or removes a `TechniqueRelation`.
 *
 * Resolved by slug rather than by constructed id: `technique-${slug}` is only
 * assigned on `create`, so a row predating that convention keeps its own
 * `cuid()`. Building a foreign key from the slug is what broke the seed's
 * relations pass against a production-cloned database.
 */
export async function addTechniqueRelation(input: {
  fromId: string;
  toSlug: string;
  kind: RelationKind;
  note?: string;
}) {
  await requireAdmin();

  const to = await prisma.technique.findUnique({
    where: { slug: input.toSlug },
    select: { id: true },
  });
  if (!to) throw new Error(`No technique with slug "${input.toSlug}"`);
  if (to.id === input.fromId) throw new Error("A technique can't relate to itself");

  const from = await prisma.technique.findUniqueOrThrow({
    where: { id: input.fromId },
    select: { slug: true },
  });

  await prisma.techniqueRelation.upsert({
    where: { fromId_toId_kind: { fromId: input.fromId, toId: to.id, kind: input.kind } },
    update: { note: input.note?.trim() || null },
    create: {
      fromId: input.fromId,
      toId: to.id,
      kind: input.kind,
      note: input.note?.trim() || null,
    },
  });

  revalidateTechniquePaths(from.slug, input.fromId);
}

export async function removeTechniqueRelation(input: {
  fromId: string;
  toId: string;
  kind: RelationKind;
}) {
  await requireAdmin();

  const from = await prisma.technique.findUniqueOrThrow({
    where: { id: input.fromId },
    select: { slug: true },
  });

  await prisma.techniqueRelation.delete({
    where: { fromId_toId_kind: { fromId: input.fromId, toId: input.toId, kind: input.kind } },
  });

  revalidateTechniquePaths(from.slug, input.fromId);
}
