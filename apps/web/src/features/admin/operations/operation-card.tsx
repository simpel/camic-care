"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { Card } from "@repo/ui/shadcn/components/ui/card";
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

export type OperationOutcome = {
  message: string;
  /** A completed run that didn't fully succeed — a partial embed, a sync that
   * skipped rows. Reported as a warning rather than rounded up to success,
   * because "half done" is the state most likely to be mistaken for done. */
  incomplete?: boolean;
};

export type OperationCardProps = {
  title: string;
  /** One sentence on what this is for. */
  summary: string;
  /** Exactly what changes when confirmed. The point of the dialog: nobody
   * should have to read the source to know what a button does to production. */
  effects: string[];
  /** What it will *not* do. Usually the more useful half — most confusion here
   * has come from expecting an action to cover something it doesn't. */
  doesNot?: string[];
  /** Money, credits or API calls. Null when it only touches the database. */
  cost?: string;
  /** Set when confirming overwrites existing data. Styles the dialog action as
   * destructive and says so in the copy. */
  overwrites?: string;
  /** Current state, so the page is worth reading and not just clicking. */
  status?: ReactNode;
  /** An input the operation needs before it can run — currently only the
   * embedding-model picker.
   *
   * Deliberately a slot rather than a prop schema: the owning card holds the
   * selection in its own state and passes `effects`/`cost` derived from it, so
   * the confirmation dialog describes *this* choice rather than the operation
   * in general. A generic input abstraction here would have to re-derive that
   * copy, which is the one thing this card exists to get right. */
  controls?: ReactNode;
  confirmLabel: string;
  buttonLabel: string;
  /** Emphasises the button when this is the action the current state calls for —
   * an empty catalogue needs seeding, stale cues need embedding. */
  recommended?: boolean;
  disabled?: boolean;
  disabledReason?: string;
  run: () => Promise<OperationOutcome>;
  /** Indicates that this operation has pending work that requires admin attention.
   * Gives the card a destructive border and an "Action Needed" badge. */
  actionRequired?: boolean;
};

/**
 * One production operation: what it does, what it costs, and a confirmation that
 * spells both out before anything happens.
 *
 * These actions were previously scattered across `/admin/cues`,
 * `/admin/evals`, `/admin/models` and `/admin/billing`, and most fired
 * immediately on click. Two problems with that. Finding them meant knowing which
 * page owned which operation, and several of them spend money or overwrite
 * content with no warning at all — the seed reverts admin content edits, the
 * guardrails eval spends real credits per turn.
 *
 * So: one shared shape, one place, and the dialog is mandatory rather than
 * optional. `effects` and `doesNot` are both required reading in the copy,
 * because the failures here have come from an action not covering what someone
 * assumed — "Embed stale" on an unseeded catalogue being the case that actually
 * happened.
 */
export function OperationCard({
  title,
  summary,
  effects,
  doesNot,
  cost,
  overwrites,
  status,
  controls,
  confirmLabel,
  buttonLabel,
  recommended = false,
  disabled = false,
  disabledReason,
  actionRequired = false,
  run,
}: OperationCardProps) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);

  const toastId = `operation-${title}`;

  async function handleRun() {
    setConfirming(false);
    setPending(true);
    toast.loading(`${title}…`, { id: toastId });
    try {
      const outcome = await run();
      if (outcome.incomplete) toast.warning(outcome.message, { id: toastId });
      else toast.success(outcome.message, { id: toastId });
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : `${title} failed`, { id: toastId });
    } finally {
      setPending(false);
    }
  }

  return (
    <Card className={`flex flex-col gap-3 p-4 transition-colors ${actionRequired ? "border-destructive/60 bg-destructive/5" : ""}`}>
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          {actionRequired && (
            <Badge variant="destructive" className="text-[10px]">
              Action Needed
            </Badge>
          )}
          {cost && (
            <Badge variant="outline" className="text-[10px]">
              {cost}
            </Badge>
          )}
          {overwrites && (
            <Badge variant="destructive" className="text-[10px]">
              overwrites
            </Badge>
          )}
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">{summary}</p>
      </div>

      {status && <div className="text-xs text-muted-foreground">{status}</div>}

      {controls && <div className="flex flex-col gap-2">{controls}</div>}

      <div className="flex items-center justify-between gap-3 pt-1">
        {disabled && disabledReason ? (
          <p className="text-xs text-muted-foreground">{disabledReason}</p>
        ) : (
          <span />
        )}
        <Button
          size="sm"
          variant={recommended ? "default" : "outline"}
          disabled={disabled || pending}
          onClick={() => setConfirming(true)}
        >
          {pending && <Loader2 className="size-3.5 animate-spin" />}
          {buttonLabel}
        </Button>
      </div>

      <AlertDialog open={confirming} onOpenChange={(open) => !open && setConfirming(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{title}</AlertDialogTitle>
            <AlertDialogDescription>{summary}</AlertDialogDescription>
            {/* Beside the description, not inside it: Base UI renders that as a
                <p>, and a list nested in a paragraph is invalid markup. */}
            <div className="flex flex-col gap-3 text-sm text-muted-foreground">
              <div className="flex flex-col gap-1">
                <p className="font-medium text-foreground">What this does</p>
                <ul className="list-disc pl-5">
                  {effects.map((effect) => (
                    <li key={effect}>{effect}</li>
                  ))}
                </ul>
              </div>

              {doesNot && doesNot.length > 0 && (
                <div className="flex flex-col gap-1">
                  <p className="font-medium text-foreground">What it does not do</p>
                  <ul className="list-disc pl-5">
                    {doesNot.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {overwrites && (
                <p className="text-destructive">
                  <strong>Overwrites:</strong> {overwrites}
                </p>
              )}

              {cost && (
                <p>
                  <strong>Cost:</strong> {cost}
                </p>
              )}
            </div>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void handleRun()}>{confirmLabel}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
