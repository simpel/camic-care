"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@repo/db";
import { requireAdmin } from "@/lib/require-admin";

const EDITABLE_TEXT_FIELDS = ["title", "hook", "tagline", "category", "imagePrompt"] as const;

function revalidateArticlePaths(slug: string, id: string) {
  revalidatePath("/admin/content");
  revalidatePath(`/admin/content/article/${id}`);
  revalidatePath(`/admin/content/article/${id}/preview`);
  revalidatePath(`/library/articles/${slug}`);
  revalidatePath("/library/articles");
}

export async function updateArticleField(articleId: string, field: string, value: string) {
  await requireAdmin();

  if (!EDITABLE_TEXT_FIELDS.includes(field as (typeof EDITABLE_TEXT_FIELDS)[number])) {
    throw new Error(`Field ${field} is not editable`);
  }

  const article = await prisma.article.update({
    where: { id: articleId },
    data: { [field]: value },
  });

  revalidateArticlePaths(article.slug, article.id);
}

/** Separate from `updateArticleField` since `readMinutes` is the one
 * non-string column — Prisma's typed `data` object rejects mixing an `Int`
 * write into the same `{ [field]: value }` shape the string fields share. */
export async function updateArticleReadMinutes(articleId: string, readMinutes: number) {
  await requireAdmin();

  const article = await prisma.article.update({
    where: { id: articleId },
    data: { readMinutes },
  });

  revalidateArticlePaths(article.slug, article.id);
}
