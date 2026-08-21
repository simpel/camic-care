"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@repo/db";
import { embedAndSaveCue, embedStaleCues } from "@repo/ai/technique-embedding";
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
  if (!Number.isFinite(weight) || weight <= 0 || weight > 2) {
    throw new Error("Weight must be between 0 and 2");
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
