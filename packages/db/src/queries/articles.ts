import { prisma } from "../index";
import type { Article } from "../../generated/prisma/client";

/** Every /learn article, in presentation order (`Article.order` — Guides
 * first, then the Insight/Report transparency docs; see
 * `prisma/seed/articles.ts`). Callers that need just the guides or just the
 * insight docs filter on `category` themselves rather than this taking a
 * filter param, since every current caller needs to render both groups
 * from one fetch. */
export async function getArticles(): Promise<Article[]> {
  return prisma.article.findMany({ orderBy: { order: "asc" } });
}

export async function getArticleBySlug(slug: string): Promise<Article | null> {
  return prisma.article.findUnique({ where: { slug } });
}
