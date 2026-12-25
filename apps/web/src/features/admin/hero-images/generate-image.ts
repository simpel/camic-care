import { prisma } from "@repo/db";
import { generateHeroImage } from "@repo/ai/admin-image-generate";
import type { ArticleImageModelId } from "@repo/ai/admin-image";
import {
  storeHeroImageFile,
  upsertArticleImage,
  upsertTechniqueImage,
  type HeroImageKind,
} from "@repo/db/queries";
import type { ContentKind } from "./schema";

export type Subject = {
  slug: string;
  imagePrompt: string | null;
};

const FILE_KIND: Record<ContentKind, HeroImageKind> = {
  article: "learn",
  technique: "techniques",
};

/** One admin-authored `{ slug, imagePrompt }` subject — `Article` and
 * `Technique` shapes only differ in which table they come from, so every
 * call past this lookup is content-kind-agnostic. Shared by the
 * single-record generator (`./actions.ts`) and the bulk generator
 * (`src/features/admin/images/actions.ts`). */
export async function loadSubject(kind: ContentKind, id: string): Promise<Subject> {
  if (kind === "article") {
    return prisma.article.findUniqueOrThrow({
      where: { id },
      select: { slug: true, imagePrompt: true },
    });
  }
  return prisma.technique.findUniqueOrThrow({
    where: { id },
    select: { slug: true, imagePrompt: true },
  });
}

/**
 * Generates the one image for a (kind, subject, model) combination, stores
 * it, and upserts its image row. Throws if the subject has no
 * prompt set yet — every call site runs this inside `Promise.allSettled` so
 * one bad subject never loses the rest of the batch it's part of.
 */
export async function generateAndStoreImage(args: {
  kind: ContentKind;
  subject: Subject;
  model: ArticleImageModelId;
  createdBy: string;
}): Promise<void> {
  const imagePrompt = args.subject.imagePrompt;
  if (!imagePrompt) {
    throw new Error("No prompt set yet — add one on the edit page first.");
  }

  const generated = await generateHeroImage({ kind: args.kind, imagePrompt, model: args.model });
  const url = await storeHeroImageFile({
    kind: FILE_KIND[args.kind],
    slug: args.subject.slug,
    bytes: generated.bytes,
    mediaType: generated.mediaType,
  });
  const upsert = args.kind === "article" ? upsertArticleImage : upsertTechniqueImage;
  await upsert({
    slug: args.subject.slug,
    url,
    prompt: generated.prompt,
    model: generated.model,
    createdBy: args.createdBy,
  });
}
