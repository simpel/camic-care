"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { reembedStaleCues } from "./actions";

const REEMBED_TOAST = "cue-reembed";

/**
 * Embeds every cue whose vector is missing or stale.
 *
 * The same `embedStaleCues` the preview build step and the nightly cron call, so
 * the three can't diverge. This one exists because the other two are invisible
 * from here: after a model change, or in an environment the build step never ran
 * in, a fully seeded catalogue can sit there unsearchable with no indication of
 * why. `staleCount` on the label is that indication.
 */
export function ReembedCuesButton({ staleCount }: { staleCount: number }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function run() {
    setPending(true);
    toast.loading("Embedding cues…", { id: REEMBED_TOAST });
    try {
      const { embedded, skipped, failed } = await reembedStaleCues();
      const summary = `${embedded} embedded, ${skipped} already current${
        failed > 0 ? `, ${failed} failed` : ""
      }`;
      // A partial failure is reported as a warning rather than success: the
      // catalogue is now searchable-ish, which is a different thing from done,
      // and the cron will retry the remainder.
      if (failed > 0) toast.warning(summary, { id: REEMBED_TOAST });
      else toast.success(summary, { id: REEMBED_TOAST });
      router.refresh();
    } catch {
      toast.error("Failed to embed cues", { id: REEMBED_TOAST });
    } finally {
      setPending(false);
    }
  }

  return (
    <Button
      size="sm"
      variant={staleCount > 0 ? "default" : "outline"}
      disabled={pending}
      onClick={() => void run()}
    >
      {pending ? (
        <Loader2 className="size-3.5 animate-spin" />
      ) : (
        <RefreshCw className="size-3.5" />
      )}
      {staleCount > 0 ? `Embed ${staleCount} stale` : "Re-embed all"}
    </Button>
  );
}
