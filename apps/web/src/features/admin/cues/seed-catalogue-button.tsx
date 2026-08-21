"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Sprout } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@repo/ui/shadcn/components/ui/alert-dialog";
import { seedCatalogue } from "./actions";

const SEED_TOAST = "seed-catalogue";

/**
 * Seeds the canonical catalogue and embeds it, in one action.
 *
 * The primary action when `cueCount` is 0 — which is the state a fresh
 * production database is in, because nothing seeds production automatically.
 * Before this existed the only visible button was "Embed stale", which on an
 * unseeded database correctly reports "0 embedded, 0 already current" and reads
 * as broken rather than as nothing-to-do.
 *
 * Confirmation-gated despite being safe: re-running it reverts any content edit
 * made through the admin UI back to what's in the seed files, which is the
 * documented behaviour but not what someone expects from a button they clicked
 * while looking for a fix.
 */
export function SeedCatalogueButton({ cueCount }: { cueCount: number }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const empty = cueCount === 0;

  async function run() {
    setPending(true);
    setConfirming(false);
    toast.loading("Seeding catalogue and embedding cues…", { id: SEED_TOAST });
    try {
      const result = await seedCatalogue();
      const summary =
        `${result.cues} cues (${result.embedded} embedded), ` +
        `${result.exerciseLinks} exercise links`;
      if (result.embedded < result.cues) {
        // Seeded but not searchable is the half-finished state worth naming, not
        // rounding up to success.
        toast.warning(`${summary} — ${result.cues - result.embedded} still have no vector`, {
          id: SEED_TOAST,
        });
      } else {
        toast.success(`${summary} — catalogue is searchable`, { id: SEED_TOAST });
      }
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to seed the catalogue", {
        id: SEED_TOAST,
      });
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <Button
        variant={empty ? "default" : "outline"}
        disabled={pending}
        onClick={() => setConfirming(true)}
      >
        {pending ? <Loader2 className="size-3.5 animate-spin" /> : <Sprout className="size-3.5" />}
        {empty ? "Seed catalogue" : "Re-seed catalogue"}
      </Button>

      <AlertDialog open={confirming} onOpenChange={(open) => !open && setConfirming(false)}>
        <AlertDialogContent>
          <AlertDialogTitle>
            {empty ? "Seed the catalogue?" : "Re-seed the catalogue?"}
          </AlertDialogTitle>
          <AlertDialogHeader>
            <AlertDialogDescription>
              {empty ? (
                <>
                  This database has no cues, so technique search currently returns nothing. Seeding
                  writes the canonical techniques, cues, facets, relations and exercises, then
                  embeds every cue.
                </>
              ) : (
                <>
                  This reverts technique copy, cues, facets and relations to what&rsquo;s in the seed
                  files — any content edit made here will be overwritten. Cues you added yourself
                  survive, and so does the suggestion policy. Then it embeds anything stale.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void run()}>
              {empty ? "Seed" : "Re-seed"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
