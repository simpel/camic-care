import type { ArticleImageRow } from "@repo/db/queries";

/**
 * The admin-generated `desktop` hero image for one /learn article, if any
 * exist yet — light and dark stacked so the theme toggle (`attribute="class"`
 * in the app's `ThemeProvider`) swaps them with pure CSS, no client JS. Cards
 * for an article with no generated image yet render text-only, same as
 * before this feature existed — a missing image is a normal, first-class
 * state, not an error.
 */
export function ArticleThumbnail({
  title,
  images,
}: {
  title: string;
  images: ArticleImageRow[] | undefined;
}) {
  const light = images?.find((i) => i.viewport === "desktop" && i.mode === "light");
  const dark = images?.find((i) => i.viewport === "desktop" && i.mode === "dark");

  if (!light && !dark) return null;

  // Cache-bust: the pathname (and CDN/browser-cached URL) stays identical
  // across a regenerate — see lib/article-image-storage.ts's doc comment.
  const lightSrc = light && `${light.url}?v=${light.updatedAt.getTime()}`;
  const darkSrc = dark && `${dark.url}?v=${dark.updatedAt.getTime()}`;

  return (
    <div className="aspect-video overflow-hidden rounded-lg border bg-muted">
      {lightSrc && (
        // eslint-disable-next-line @next/next/no-img-element -- Blob-hosted, admin-generated content; not a build-time-known asset next/image can optimize
        <img
          src={lightSrc}
          alt={title}
          className={darkSrc ? "h-full w-full object-cover dark:hidden" : "h-full w-full object-cover"}
        />
      )}
      {darkSrc && (
        // eslint-disable-next-line @next/next/no-img-element -- see above
        <img
          src={darkSrc}
          alt={title}
          className={lightSrc ? "hidden h-full w-full object-cover dark:block" : "h-full w-full object-cover"}
        />
      )}
    </div>
  );
}
