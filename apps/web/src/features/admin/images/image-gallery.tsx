"use client";

import Image from "next/image";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@repo/ui/shadcn/components/ui/dialog";
import type { GalleryImage } from "./types";

const KIND_LABELS = { article: "Article", technique: "Technique" } as const;

export function ImageGallery({ images }: { images: GalleryImage[] }) {
  if (images.length === 0) {
    return <p className="text-sm text-muted-foreground">No images generated yet.</p>;
  }

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
      {images.map((image) => {
        const src = `${image.url}?v=${image.updatedAt.getTime()}`;

        return (
          <Dialog key={`${image.kind}-${image.slug}`}>
            <div className="flex flex-col gap-1">
              <DialogTrigger
                render={
                  <button
                    type="button"
                    className="relative aspect-video w-full cursor-zoom-in overflow-hidden rounded-md border outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                }
              >
                <Image
                  src={src}
                  alt={image.title}
                  fill
                  sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 16vw"
                  className="object-cover"
                />
              </DialogTrigger>
              <p className="truncate text-xs font-medium" title={image.title}>
                {image.title}
              </p>
              <Badge variant="secondary" className="w-fit text-[10px]">
                {KIND_LABELS[image.kind]}
              </Badge>
            </div>

            <DialogContent className="max-w-[calc(100%-2rem)] p-4 sm:max-w-3xl">
              <DialogHeader>
                <DialogTitle>{image.title}</DialogTitle>
                <DialogDescription>
                  {KIND_LABELS[image.kind]} · {image.costUsd != null ? `$${image.costUsd.toFixed(2)}` : "cost unknown"}
                </DialogDescription>
              </DialogHeader>
              <div className="relative aspect-video w-full overflow-hidden rounded-md border">
                <Image src={src} alt={image.title} fill sizes="(max-width: 640px) 100vw, 768px" className="object-contain" />
              </div>
              <details className="text-xs text-muted-foreground">
                <summary className="cursor-pointer select-none">Prompt</summary>
                <p className="mt-1 whitespace-pre-wrap">{image.prompt}</p>
              </details>
            </DialogContent>
          </Dialog>
        );
      })}
    </div>
  );
}
