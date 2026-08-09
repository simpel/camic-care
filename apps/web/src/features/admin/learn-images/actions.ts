"use server";

import { revalidatePath } from "next/cache";
import { generateArticleImage, type ArticleImageMode, type ArticleViewport } from "@repo/ai/admin-image";
import { upsertArticleImage } from "@repo/db/queries";
import { requireAdmin } from "@/lib/require-admin";
import { uploadArticleImage } from "@/lib/article-image-storage";
import { generateArticleImagesSchema } from "./schema";

export type GenerateSlotResult = {
  viewport: ArticleViewport;
  mode: ArticleImageMode;
  status: "ok" | "error";
  message?: string;
};

export type GenerateArticleImagesResult = { results: GenerateSlotResult[] };

/**
 * Generates one image per (viewport, mode) combination the admin selected,
 * uploads each to Blob, and upserts its `ArticleImage` row. Runs every
 * combination independently (`Promise.allSettled`) so one failed generation
 * — a model timeout, a moderation refusal — doesn't lose the others in the
 * same submit.
 */
export async function generateArticleImages(
  rawInput: unknown,
): Promise<GenerateArticleImagesResult> {
  const session = await requireAdmin();
  const input = generateArticleImagesSchema.parse(rawInput);

  const combos = input.viewports.flatMap((viewport) =>
    input.modes.map((mode) => ({ viewport, mode })),
  );

  const settled = await Promise.allSettled(
    combos.map(async ({ viewport, mode }) => {
      const generated = await generateArticleImage({
        motif: input.motif,
        viewport,
        mode,
        model: input.model,
      });
      const url = await uploadArticleImage({
        slug: input.slug,
        viewport,
        mode,
        bytes: generated.bytes,
        mediaType: generated.mediaType,
      });
      await upsertArticleImage({
        slug: input.slug,
        viewport,
        mode,
        url,
        motif: input.motif,
        prompt: generated.prompt,
        model: generated.model,
        createdBy: session.user.id,
      });
    }),
  );

  const results: GenerateSlotResult[] = settled.map((outcome, i) => {
    const { viewport, mode } = combos[i]!;
    if (outcome.status === "fulfilled") {
      return { viewport, mode, status: "ok" };
    }
    console.error(`[learn-images] ${input.slug} ${viewport}/${mode} failed`, outcome.reason);
    return {
      viewport,
      mode,
      status: "error",
      message: outcome.reason instanceof Error ? outcome.reason.message : "Generation failed.",
    };
  });

  if (results.some((r) => r.status === "ok")) {
    revalidatePath("/admin/learn-images");
    revalidatePath(`/learn/${input.slug}`);
    revalidatePath("/learn");
  }

  return { results };
}
