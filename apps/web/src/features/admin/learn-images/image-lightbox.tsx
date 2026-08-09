"use client";

import { VIEWPORT_LABELS, MODE_LABELS, type ArticleViewport, type ArticleImageMode } from "@repo/ai/admin-image";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@repo/ui/shadcn/components/ui/dialog";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import type { ArticleImageRow } from "@repo/db/queries";

export function ArticleImageThumbnail({
  title,
  row,
}: {
  title: string;
  row: ArticleImageRow;
}) {
  const viewport = row.viewport as ArticleViewport;
  const mode = row.mode as ArticleImageMode;
  const alt = `${title} — ${VIEWPORT_LABELS[viewport]}, ${MODE_LABELS[mode]}`;
  // Cache-bust: the pathname (and CDN/browser-cached URL) stays identical
  // across a regenerate — see article-image-storage.ts's doc comment.
  const src = `${row.url}?v=${row.updatedAt.getTime()}`;

  return (
    <Dialog>
      <div className="flex flex-col gap-1">
        <DialogTrigger
          render={
            <button
              type="button"
              className="cursor-zoom-in rounded-md border outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          }
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- admin-only thumbnail of a Blob-hosted, arbitrary-aspect-ratio image */}
          <img src={src} alt={alt} className="aspect-square w-full rounded-md object-cover" />
        </DialogTrigger>
        <Badge variant="secondary" className="w-fit text-[10px]">
          {row.viewport} · {row.mode}
        </Badge>
        <details className="text-[10px] text-muted-foreground">
          <summary className="cursor-pointer select-none">Prompt</summary>
          <p className="mt-1 whitespace-pre-wrap">{row.prompt}</p>
        </details>
      </div>

      <DialogContent className="max-w-[calc(100%-2rem)] p-4 sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {VIEWPORT_LABELS[viewport]} · {MODE_LABELS[mode]}
          </DialogDescription>
        </DialogHeader>
        {/* eslint-disable-next-line @next/next/no-img-element -- see above */}
        <img src={src} alt={alt} className="w-full rounded-md border object-contain" />
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer select-none">Prompt</summary>
          <p className="mt-1 whitespace-pre-wrap">{row.prompt}</p>
        </details>
      </DialogContent>
    </Dialog>
  );
}
