"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";

const SYNC_MODELS_TOAST = "sync-models";

/** Manual recovery/first-run path for `GatewayModel` (issue #159) — mirrors
 * `sync-catalog-button.tsx`'s toast/refresh pattern. Secondary action on
 * `/admin/models` next to the primary "New preset" CTA, so it carries no
 * decorative icon (repo convention: only the page's primary action gets
 * one) — the `Loader2` shown while syncing is a functional pending-state
 * spinner, not a decorative icon, per the save-state UI rules. */
export function SyncModelsButton() {
  const router = useRouter();
  const [syncing, setSyncing] = useState(false);

  async function handleSync() {
    setSyncing(true);
    toast.loading("Syncing catalog from Gateway…", { id: SYNC_MODELS_TOAST });
    try {
      const response = await fetch("/api/admin/models/sync-catalog", { method: "POST" });
      if (!response.ok) throw new Error("Failed to sync model catalog");
      const summary: { synced: number } = await response.json();
      toast.success(`Synced ${summary.synced} model${summary.synced === 1 ? "" : "s"}`, {
        id: SYNC_MODELS_TOAST,
      });
      router.refresh();
    } catch {
      toast.error("Failed to sync model catalog", { id: SYNC_MODELS_TOAST });
    } finally {
      setSyncing(false);
    }
  }

  return (
    <Button size="sm" variant="outline" onClick={handleSync} disabled={syncing}>
      {syncing && <Loader2 className="mr-1.5 size-4 animate-spin" />}
      Sync models
    </Button>
  );
}
