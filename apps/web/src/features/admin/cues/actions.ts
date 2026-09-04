"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@repo/db";
import { refreshDecisionConfig } from "@repo/ai";
import {
  embedAndSaveCue,
  embedStaleCues,
  resolveEmbeddingModel,
} from "@repo/ai/technique-embedding";
import {
  embeddingModelLabel,
  isAllowedEmbeddingModel,
} from "@repo/ai/embedding-models";
import { updateRetrievalConfig } from "@repo/db/queries";
import { seedContent } from "@repo/db/seed/content";
import { requireAdmin } from "@/lib/require-admin";

/**
 * Writes behind `/admin/cues`. Server actions rather than `/api/admin/*` routes,
 * matching the neighbouring `/admin/content` surface — a cue is catalogue
 * content, not billing-adjacent config like `/admin/models`.
 */

function revalidateCuePaths(techniqueId?: string) {
  revalidatePath("/admin/cues");
  if (techniqueId) {
    revalidatePath(`/admin/content/technique/${techniqueId}`);
  }
}

/**
 * Embeds a cue without letting a Gateway failure fail the caller's write.
 *
 * A cue with a stale vector is a recoverable state — `/api/cron/cue-embeddings`
 * sweeps it nightly and the re-embed action below does it on demand — whereas
 * losing an admin's edit because an unrelated network call failed is not. The
 * same reasoning the retired `maybeRegenerateEmbedding` used.
 */
async function embedBestEffort(cue: { id: string; text: string }) {
  try {
    await embedAndSaveCue(cue);
  } catch (err) {
    console.error(`[admin] failed to embed cue ${cue.id}; the nightly cron will retry`, err);
  }
}

/**
 * Marks cues reviewed, which is what admits an `llm_drafted` cue into live
 * search, and embeds them.
 *
 * Approving is the moment a draft starts affecting what people are offered, so
 * the embed happens here rather than being left to the cron: an approved cue
 * with no vector is invisible, which looks exactly like the approval not having
 * worked.
 */
export async function approveCues(cueIds: string[]) {
  const session = await requireAdmin();
  if (cueIds.length === 0) return;

  await prisma.techniqueCue.updateMany({
    where: { id: { in: cueIds } },
    data: { reviewedAt: new Date(), reviewedBy: session.user.id },
  });

  const cues = await prisma.techniqueCue.findMany({
    where: { id: { in: cueIds } },
    select: { id: true, text: true, embeddingSourceHash: true },
  });
  for (const cue of cues) {
    if (cue.embeddingSourceHash === null) await embedBestEffort(cue);
  }

  revalidateCuePaths();
}

/** Returns a cue to the queue. Its vector is left in place: the text hasn't
 * changed, so re-approving later costs nothing, and the cue is excluded from
 * search by `reviewedAt` alone. */
export async function unapproveCue(cueId: string) {
  await requireAdmin();
  const cue = await prisma.techniqueCue.update({
    where: { id: cueId },
    data: { reviewedAt: null, reviewedBy: null },
    select: { techniqueId: true },
  });
  revalidateCuePaths(cue.techniqueId);
}

export async function updateCueText(cueId: string, text: string) {
  await requireAdmin();
  const trimmed = text.trim();
  if (!trimmed) throw new Error("A cue can't be empty");

  const cue = await prisma.techniqueCue.update({
    where: { id: cueId },
    data: { text: trimmed },
    select: { id: true, text: true, techniqueId: true },
  });

  // Text is the only field the embedding derives from, so this is the one edit
  // that invalidates the vector.
  await embedBestEffort(cue);
  revalidateCuePaths(cue.techniqueId);
}

export async function updateCueWeight(cueId: string, weight: number) {
  await requireAdmin();
  if (!Number.isFinite(weight) || weight <= 0 || weight > 1) {
    throw new Error("Weight must be between 0 and 1");
  }
  // No re-embed: weight is applied at query time, multiplied into the cue's
  // similarity, and is not part of the embedded text.
  const cue = await prisma.techniqueCue.update({
    where: { id: cueId },
    data: { weight },
    select: { techniqueId: true },
  });
  revalidateCuePaths(cue.techniqueId);
}

export async function deleteCue(cueId: string) {
  await requireAdmin();
  // `TechniqueOfferCandidate.matchedCueId` is SET NULL, so deleting a cue the
  // offer history proved bad doesn't destroy the history that proved it.
  const cue = await prisma.techniqueCue.delete({
    where: { id: cueId },
    select: { techniqueId: true },
  });
  revalidateCuePaths(cue.techniqueId);
}

/** Adds a cue by hand. `admin_authored` and reviewed immediately — someone
 * typing a cue into this form has by definition reviewed it, and the origin is
 * also what protects it from being deleted by the next reseed. */
export async function createCue(input: {
  techniqueId: string;
  kind: "utterance" | "somatic" | "behavior" | "situation";
  text: string;
  weight?: number;
}) {
  const session = await requireAdmin();
  const text = input.text.trim();
  if (!text) throw new Error("A cue can't be empty");

  const cue = await prisma.techniqueCue.create({
    data: {
      techniqueId: input.techniqueId,
      kind: input.kind,
      text,
      weight: input.weight ?? 1,
      origin: "admin_authored",
      reviewedAt: new Date(),
      reviewedBy: session.user.id,
    },
    select: { id: true, text: true, techniqueId: true },
  });

  await embedBestEffort(cue);
  revalidateCuePaths(cue.techniqueId);
}

/**
 * Embeds every cue whose stored hash no longer matches its text.
 *
 * Same `embedStaleCues` the preview build step and the nightly cron call, so
 * this can't drift from them. The button exists because the other two are
 * invisible from here: after a model change, or on an environment the build step
 * never ran in, this is the way to see the catalogue become searchable.
 */
export async function reembedStaleCues() {
  await requireAdmin();
  const result = await embedStaleCues();
  revalidateCuePaths();
  return result;
}

/**
 * Switches the embedding model, and re-embeds in the same action.
 *
 * Two guardrails, both server-side.
 *
 * **The dimension lock.** `TechniqueCue.embedding` is `vector(1536)`, so the
 * model has to produce exactly that width, and the allowlist in
 * `@repo/ai/embedding-models` is where that is decided — every entry produces
 * 1536, so membership *is* the check. Validated here rather than trusted from
 * the picker: the picker offering only allowed options is convenience, and this
 * is a server action, which is a public endpoint. Same posture as
 * `/api/admin/models/*` filtering a gated feature's presets in the UI while the
 * route is what actually enforces it.
 *
 * **The re-embed is part of the operation, not a follow-up.** Writing this
 * column marks every cue stale — the model id is folded into
 * `cueEmbeddingSourceHash` — so between the save and the next embed, search
 * returns less than it should. Leaving that to the 03:15 cron would mean a
 * degraded catalogue for up to a day, and leaving it to the button next door
 * means relying on somebody noticing. `seedCatalogue` below embeds for exactly
 * the same reason: seeded-but-unembedded is the half-finished state that
 * shipped to every preview for weeks.
 *
 * `refreshDecisionConfig()` immediately afterwards, because the config is
 * fronted by a 60-second cache and the whole point of a model switch is
 * watching the next few searches.
 */
export async function setEmbeddingModel(modelId: string, options: { reembed: boolean }) {
  const session = await requireAdmin();

  if (!isAllowedEmbeddingModel(modelId)) {
    throw new Error(
      `"${modelId}" is not an allowed embedding model. The cue index is a vector(1536) ` +
        `column, so only models producing exactly 1536 dimensions may be selected.`,
    );
  }

  const before = await resolveEmbeddingModel();
  if (before.id === modelId && !options.reembed) {
    return { changed: false, modelId, label: embeddingModelLabel(modelId), embedded: 0, failed: 0 };
  }

  await updateRetrievalConfig({ embeddingModelId: modelId }, session.user.id);
  await refreshDecisionConfig();

  const embedResult = options.reembed
    ? await embedStaleCues()
    : { embedded: 0, skipped: 0, failed: 0 };

  revalidateCuePaths();
  revalidatePath("/admin/operations");
  revalidatePath("/admin/decisions");

  return {
    changed: before.id !== modelId,
    modelId,
    label: embeddingModelLabel(modelId),
    embedded: embedResult.embedded,
    failed: embedResult.failed,
  };
}

/**
 * Seeds the canonical catalogue, then embeds it.
 *
 * Production is not seeded by anything automatic — `seed-if-preview.mjs` is
 * preview-only and `prisma/seed/index.ts` refuses to run there by design — so a
 * fresh production database has techniques but **no cues at all**. That state is
 * genuinely confusing from the admin UI: "Embed stale" correctly reports
 * "0 embedded, 0 already current" because there is nothing to embed, which reads
 * as a broken button rather than an unseeded catalogue. This is the action that
 * was missing.
 *
 * Safe in any environment: `seedContent()` upserts canonical content on stable
 * keys (techniques on `name`, exercises and articles on `slug`) and the
 * suggestion policy is create-if-missing, so an admin's tuning survives. It
 * touches no user data. Re-running it is the documented "revert content to
 * canonical" operation.
 *
 * Embeds in the same action rather than leaving it to the button next door,
 * because seeded-but-unembedded is exactly the half-finished state that shipped
 * to every preview for weeks. One click should produce a searchable catalogue or
 * report why it didn't.
 */
export async function seedCatalogue() {
  await requireAdmin();

  await seedContent();
  const embedResult = await embedStaleCues();

  const [cues, embedded, exerciseLinks] = await Promise.all([
    prisma.techniqueCue.count(),
    prisma.techniqueCue.count({ where: { NOT: { embeddingSourceHash: null } } }),
    prisma.techniqueExercise.count(),
  ]);

  revalidateCuePaths();
  revalidatePath("/admin/decisions");
  revalidatePath("/library/techniques");
  revalidatePath("/library/exercises");

  return { ...embedResult, cues, embedded, exerciseLinks };
}
