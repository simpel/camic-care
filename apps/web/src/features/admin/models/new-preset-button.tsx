"use client";

import { Plus } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { PresetDialog } from "./preset-dialog";
import type { LanguageModelOption } from "./types";

/** The page's primary CTA (repo convention: primary buttons carry an icon
 * to anchor the action) — opens `PresetDialog` with no `preset`, i.e. create. */
export function NewPresetButton({ languageModels }: { languageModels: LanguageModelOption[] }) {
  return (
    <PresetDialog
      languageModels={languageModels}
      trigger={
        <Button size="sm">
          <Plus className="mr-1.5 size-4" />
          New preset
        </Button>
      }
    />
  );
}
