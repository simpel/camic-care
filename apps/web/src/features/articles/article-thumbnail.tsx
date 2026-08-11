import Image from "next/image";
import type { ArticleImageRow } from "@repo/db/queries";
import { cn } from "@repo/ui/shadcn/lib/utils";

/**
 * The admin-generated hero image for one /learn article, if it exists yet —
 * one image, used everywhere the article's image appears (card, detail
 * page, OpenGraph). Cards for an article with no generated image yet
 * render text-only, same as before this feature existed — a missing image
 * is a normal, first-class state, not an error.
 */
export function ArticleThumbnail({
  title,
  image,
  className,
  sizes = "(max-width: 640px) 100vw, 50vw",
}: {
  title: string;
  image: ArticleImageRow | undefined;
  /** Overrides the default aspect-video/rounded-lg box, e.g. for a small
   * side-by-side preview instead of a full-width card thumbnail. */
  className?: string;
  sizes?: string;
}) {
  if (!image) return null;

  // Cache-bust: the pathname (and CDN/browser-cached URL) stays identical
  // across a regenerate — see lib/hero-image-storage.ts's doc comment.
  const src = `${image.url}?v=${image.updatedAt.getTime()}`;

  return (
    <div className={cn("relative aspect-video overflow-hidden rounded-lg border bg-muted", className)}>
      <Image src={src} alt={title} fill sizes={sizes} className="object-cover" />
    </div>
  );
}
