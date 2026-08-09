import { prisma } from "../index";

export type ArticleViewport = "desktop" | "tablet" | "mobile";
export type ArticleImageMode = "light" | "dark";

export type ArticleImageRow = {
  slug: string;
  viewport: string;
  mode: string;
  url: string;
  motif: string;
  prompt: string;
  createdAt: Date;
  /** Bumped on every regeneration (`@updatedAt`) — use as a cache-busting
   * query param on any `<img>` rendering `url`, since the pathname (and
   * therefore the CDN/browser-cached URL) stays the same across a
   * regenerate. See `article-image-storage.ts`'s doc comment. */
  updatedAt: Date;
};

const ARTICLE_IMAGE_ROW_SELECT = {
  slug: true,
  viewport: true,
  mode: true,
  url: true,
  motif: true,
  prompt: true,
  createdAt: true,
  updatedAt: true,
} as const;

/** Every generated image for one /learn article slug, across all
 * (viewport, mode) slots generated so far — never assume all six are
 * present. */
export async function getArticleImages(slug: string): Promise<ArticleImageRow[]> {
  return prisma.articleImage.findMany({
    where: { slug },
    select: ARTICLE_IMAGE_ROW_SELECT,
    orderBy: [{ viewport: "asc" }, { mode: "asc" }],
  });
}

/** Every slug that has at least one generated image, mapped to its rows —
 * one query for the admin grid instead of one per article. */
export async function getArticleImagesBySlug(): Promise<Map<string, ArticleImageRow[]>> {
  const rows = await prisma.articleImage.findMany({
    select: ARTICLE_IMAGE_ROW_SELECT,
    orderBy: [{ viewport: "asc" }, { mode: "asc" }],
  });
  const bySlug = new Map<string, ArticleImageRow[]>();
  for (const row of rows) {
    const existing = bySlug.get(row.slug);
    if (existing) existing.push(row);
    else bySlug.set(row.slug, [row]);
  }
  return bySlug;
}

export type UpsertArticleImageInput = {
  slug: string;
  viewport: ArticleViewport;
  mode: ArticleImageMode;
  url: string;
  motif: string;
  prompt: string;
  model: string;
  createdBy?: string;
};

/** One row per (slug, viewport, mode) — regenerating a slot overwrites its
 * previous image rather than accumulating history, since only the latest
 * is ever rendered. */
export async function upsertArticleImage(input: UpsertArticleImageInput): Promise<void> {
  await prisma.articleImage.upsert({
    where: {
      slug_viewport_mode: { slug: input.slug, viewport: input.viewport, mode: input.mode },
    },
    create: input,
    update: {
      url: input.url,
      motif: input.motif,
      prompt: input.prompt,
      model: input.model,
      createdBy: input.createdBy,
    },
  });
}
