"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/require-admin";
import { generateAndStoreImage, loadSubject } from "./generate-image";
import { generateHeroImagesSchema } from "./schema";

export type GenerateHeroImageResult = { status: "ok" } | { status: "error"; message: string };

/**
 * Generates the one image for a single article or technique, uploads it to
 * Blob, and upserts its image row.
 */
export async function generateHeroImages(rawInput: unknown): Promise<GenerateHeroImageResult> {
  const session = await requireAdmin();
  const input = generateHeroImagesSchema.parse(rawInput);
  const subject = await loadSubject(input.kind, input.id);

  try {
    await generateAndStoreImage({
      kind: input.kind,
      subject,
      model: input.model,
      createdBy: session.user.id,
    });
  } catch (error) {
    console.error(`[hero-images] ${input.kind} ${subject.slug} failed`, error);
    return { status: "error", message: error instanceof Error ? error.message : "Generation failed." };
  }

  revalidatePath(`/admin/content/${input.kind}/${input.id}`);
  revalidatePath(`/admin/content/${input.kind}/${input.id}/preview`);
  revalidatePath("/admin/content");
  revalidatePath("/admin/images");
  if (input.kind === "article") {
    revalidatePath(`/library/articles/${subject.slug}`);
    revalidatePath("/library/articles");
  } else {
    revalidatePath(`/library/techniques/${subject.slug}`);
    revalidatePath("/library/techniques");
  }

  return { status: "ok" };
}
