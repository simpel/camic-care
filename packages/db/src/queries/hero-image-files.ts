import { createHash } from "node:crypto";
import { prisma } from "../index";

/** Sets the URL prefix, so a /learn article and a technique with the same
 * slug never collide. */
export type HeroImageKind = "learn" | "techniques";

const EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

/**
 * Stores a hero image, replacing the subject's previous one, and returns the
 * path it's served at (`apps/web/app/hero-images`). The path carries a content
 * hash, so a regenerated image gets a new URL and responses can be cached
 * forever.
 */
export async function storeHeroImageFile(args: {
  kind: HeroImageKind;
  slug: string;
  bytes: Uint8Array;
  mediaType: string;
}): Promise<string> {
  const { kind, slug, mediaType } = args;
  const extension = EXTENSIONS[mediaType];
  if (!extension) throw new Error(`Unsupported hero image type "${mediaType}"`);

  const data = new Uint8Array(args.bytes);
  const hash = createHash("sha256").update(data).digest("hex").slice(0, 16);
  await prisma.heroImageFile.upsert({
    where: { kind_slug: { kind, slug } },
    create: { kind, slug, hash, mediaType, data },
    update: { hash, mediaType, data },
  });
  return `/hero-images/${kind}/${slug}/${hash}.${extension}`;
}

/** The stored file, or `null` when `hash` isn't the subject's current image. */
export async function getHeroImageFile(kind: string, slug: string, hash: string) {
  return prisma.heroImageFile.findFirst({
    where: { kind, slug, hash },
    select: { data: true, mediaType: true },
  });
}
