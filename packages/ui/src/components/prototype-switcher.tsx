"use client";

import { useCallback, useEffect } from "react";
import { ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";

export interface PrototypeVariantDef {
  key: string;
  name: string;
  description: string;
}

export interface PrototypeSwitcherProps {
  variants: PrototypeVariantDef[];
  currentKey: string;
  onSelectKey: (key: string) => void;
}

export function PrototypeSwitcher({
  variants,
  currentKey,
  onSelectKey,
}: PrototypeSwitcherProps) {
  const currentIndex = variants.findIndex((v) => v.key === currentKey);
  const activeVariant = variants[currentIndex >= 0 ? currentIndex : 0] ?? variants[0];

  // `useCallback` so the keydown effect below can depend on these directly
  // rather than on the values they happen to close over. The effect previously
  // listed `[currentIndex, variants]` and omitted `onSelectKey`, so a parent
  // passing a fresh callback without also changing the variant list left the
  // window listener holding the stale one.
  const goPrev = useCallback(() => {
    if (variants.length === 0) return;
    const prevIdx = (currentIndex - 1 + variants.length) % variants.length;
    const prevVariant = variants[prevIdx];
    if (prevVariant) {
      onSelectKey(prevVariant.key);
    }
  }, [currentIndex, variants, onSelectKey]);

  const goNext = useCallback(() => {
    if (variants.length === 0) return;
    const nextIdx = (currentIndex + 1) % variants.length;
    const nextVariant = variants[nextIdx];
    if (nextVariant) {
      onSelectKey(nextVariant.key);
    }
  }, [currentIndex, variants, onSelectKey]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      const isInput =
        activeEl?.tagName === "INPUT" ||
        activeEl?.tagName === "TEXTAREA" ||
        activeEl?.getAttribute("contenteditable") === "true";

      if (isInput) return;

      if (e.key === "ArrowLeft") {
        goPrev();
      } else if (e.key === "ArrowRight") {
        goNext();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [goPrev, goNext]);

  if (!activeVariant) return null;

  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 p-1.5 pl-3 pr-2 rounded-full border border-primary/20 bg-background/95 backdrop-blur-md shadow-2xl shadow-primary/10 transition-all duration-300">
      <div className="flex items-center gap-2 pr-2 border-r border-border/50">
        <Sparkles className="size-4 text-primary shrink-0 animate-pulse" />
        <div className="flex flex-col">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-primary">
              Prototype
            </span>
            <span className="text-xs font-semibold text-foreground">
              Variant {activeVariant.key}: {activeVariant.name}
            </span>
          </div>
          <span className="text-[10px] text-muted-foreground line-clamp-1 max-w-[280px]">
            {activeVariant.description}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          className="size-7 rounded-full hover:bg-muted"
          onClick={goPrev}
          aria-label="Previous prototype variant"
        >
          <ChevronLeft className="size-4" />
        </Button>
        <span className="text-[11px] font-mono text-muted-foreground px-1">
          {currentIndex + 1}/{variants.length}
        </span>
        <Button
          variant="ghost"
          size="icon"
          className="size-7 rounded-full hover:bg-muted"
          onClick={goNext}
          aria-label="Next prototype variant"
        >
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </div>
  );
}
