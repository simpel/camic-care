"use client";

import Image from "next/image";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@repo/ui/shadcn/components/ui/dialog";

export type HeroImageRow = {
  url: string;
  prompt: string;
  updatedAt: Date;
};

export function HeroImageThumbnail({ title, row }: { title: string; row: HeroImageRow }) {
  // Cache-bust: the pathname (and CDN/browser-cached URL) stays identical
  // across a regenerate — see lib/hero-image-storage.ts's doc comment.
  const src = `${row.url}?v=${row.updatedAt.getTime()}`;

  return (
    <Dialog>
      <div className="flex flex-col gap-1">
        <DialogTrigger
          render={
            <button
              type="button"
              className="relative aspect-video w-full cursor-zoom-in overflow-hidden rounded-md border outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          }
        >
          <Image src={src} alt={title} fill sizes="(max-width: 640px) 50vw, 200px" className="object-cover" />
        </DialogTrigger>
        <details className="text-[10px] text-muted-foreground">
          <summary className="cursor-pointer select-none">Prompt</summary>
          <p className="mt-1 whitespace-pre-wrap">{row.prompt}</p>
        </details>
      </div>

      <DialogContent className="max-w-[calc(100%-2rem)] p-4 sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="relative aspect-video w-full overflow-hidden rounded-md border">
          <Image src={src} alt={title} fill sizes="(max-width: 640px) 100vw, 768px" className="object-contain" />
        </div>
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer select-none">Prompt</summary>
          <p className="mt-1 whitespace-pre-wrap">{row.prompt}</p>
        </details>
      </DialogContent>
    </Dialog>
  );
}
