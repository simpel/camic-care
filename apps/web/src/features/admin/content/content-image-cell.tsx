"use client";

import Image from "next/image";
import { ImageOff } from "lucide-react";
import { Avatar, AvatarImage, AvatarFallback } from "@repo/ui/shadcn/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@repo/ui/shadcn/components/ui/dialog";
import type { HeroImageRow } from "@/src/features/admin/hero-images/hero-image-thumbnail";

export function ContentImageCell({ title, image }: { title: string; image: HeroImageRow | null }) {
  if (!image) {
    return (
      <Avatar className="border border-dashed bg-muted">
        <AvatarFallback>
          <ImageOff className="size-3.5 text-muted-foreground" />
        </AvatarFallback>
      </Avatar>
    );
  }

  const src = `${image.url}?v=${image.updatedAt.getTime()}`;

  return (
    <Dialog>
      <DialogTrigger
        render={
          <button type="button" className="cursor-zoom-in outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-full" />
        }
      >
        <Avatar>
          <AvatarImage src={src} alt={title} />
          <AvatarFallback>{title.slice(0, 1)}</AvatarFallback>
        </Avatar>
      </DialogTrigger>

      <DialogContent className="max-w-[calc(100%-2rem)] p-6 sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="relative aspect-video w-full overflow-hidden rounded-md border">
          <Image src={src} alt={title} fill sizes="(max-width: 640px) 100vw, 640px" className="object-contain" />
        </div>
      </DialogContent>
    </Dialog>
  );
}
