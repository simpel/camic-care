import Image from "next/image";
import type { TechniqueImageRow } from "@repo/db/queries";

/**
 * The admin-generated hero image for one technique, if it exists yet — one
 * image, used everywhere the technique's image appears (card, detail page,
 * OpenGraph). Same pattern as `article-thumbnail.tsx`'s `ArticleThumbnail`.
 * Cards for a technique with no generated image yet render text-only, same
 * as before this feature existed — a missing image is a normal,
 * first-class state, not an error.
 */
export function TechniqueThumbnail({
  title,
  image,
}: {
  title: string;
  image: TechniqueImageRow | undefined;
}) {
  if (!image) return null;

  // Cache-bust: the pathname (and CDN/browser-cached URL) stays identical
  // across a regenerate — see lib/hero-image-storage.ts's doc comment.
  const src = `${image.url}?v=${image.updatedAt.getTime()}`;

  return (
    <div className="relative aspect-video overflow-hidden rounded-lg border bg-muted">
      <Image src={src} alt={title} fill sizes="(max-width: 640px) 100vw, 50vw" className="object-cover" />
    </div>
  );
}
