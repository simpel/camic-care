import { prisma } from "../index";

export type ArticleImageRow = {
  slug: string;
  url: string;
  prompt: string;
  /** The Gateway model id the image was generated with (e.g.
   * `"google/imagen-4.0-ultra-generate-001"`) — used to look up its
   * per-image cost via `@repo/ai/admin-image`'s `costForGatewayModel`. */
  model: string;
  createdAt: Date;
  /** Bumped on every regeneration (`@updatedAt`) — use as a cache-busting
   * query param on any `<img>` rendering `url`, since the pathname (and
   * therefore the CDN/browser-cached URL) stays the same across a
   * regenerate. See `hero-image-storage.ts`'s doc comment. */
  updatedAt: Date;
};

const ARTICLE_IMAGE_ROW_SELECT = {
  slug: true,
  url: true,
  prompt: true,
  model: true,
  createdAt: true,
  updatedAt: true,
} as const;

/** The one generated image for a /learn article slug, used everywhere the
 * article's image appears (card, detail page, OpenGraph) — `null` when
 * nothing's been generated for that slug yet, a normal, first-class
 * state. */
export async function getArticleImage(slug: string): Promise<ArticleImageRow | null> {
  return prisma.articleImage.findUnique({
    where: { slug },
    select: ARTICLE_IMAGE_ROW_SELECT,
  });
}

/** Every slug that has a generated image, mapped to its row — one query for
 * the admin grid and index pages instead of one per article. */
export async function getArticleImagesBySlug(): Promise<Map<string, ArticleImageRow>> {
  const rows = await prisma.articleImage.findMany({
    select: ARTICLE_IMAGE_ROW_SELECT,
  });
  return new Map(rows.map((row) => [row.slug, row]));
}

export type UpsertArticleImageInput = {
  slug: string;
  url: string;
  prompt: string;
  model: string;
  createdBy?: string;
};

/** One row per slug — regenerating overwrites the previous image rather
 * than accumulating history, since only the latest is ever rendered. */
export async function upsertArticleImage(input: UpsertArticleImageInput): Promise<void> {
  await prisma.articleImage.upsert({
    where: { slug: input.slug },
    create: input,
    update: {
      url: input.url,
      prompt: input.prompt,
      model: input.model,
      createdBy: input.createdBy,
    },
  });
}
