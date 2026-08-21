"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { Input } from "@repo/ui/shadcn/components/ui/input";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/shadcn/components/ui/table";
import { approveCues, deleteCue, updateCueText } from "./actions";
import { CUE_KIND_LABELS, type CueReviewRow } from "./types";

const APPROVE_TOAST = "cue-approve";
const DELETE_TOAST = "cue-delete";
const EDIT_TOAST = "cue-edit";

/**
 * The drafted-cue review queue.
 *
 * An `llm_drafted` cue is excluded from live search until it's reviewed, so this
 * is the gate between a drafting run and anything reaching a real conversation.
 * The two useful verdicts are approve and delete, and both are one click —
 * anything slower and a 300-row queue never gets worked.
 *
 * Editing is inline and saves on blur, matching the technique edit form. A draft
 * that's nearly right is the common case; making "fix the wording, then approve"
 * a two-step interaction is what would push someone toward approving it as-is.
 */
export function CueReviewQueue({ rows }: { rows: CueReviewRow[] }) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, setPending] = useState<string | null>(null);
  const [bulkPending, setBulkPending] = useState(false);
  const [deleting, setDeleting] = useState<CueReviewRow | null>(null);

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function approve(ids: string[], label: string) {
    if (ids.length === 1) setPending(ids[0]!);
    else setBulkPending(true);
    toast.loading(`Approving ${label}…`, { id: APPROVE_TOAST });
    try {
      await approveCues(ids);
      toast.success(`Approved ${label}`, { id: APPROVE_TOAST });
      setSelected(new Set());
      router.refresh();
    } catch {
      toast.error(`Failed to approve ${label}`, { id: APPROVE_TOAST });
    } finally {
      setPending(null);
      setBulkPending(false);
    }
  }

  async function remove(row: CueReviewRow) {
    setPending(row.id);
    toast.loading("Deleting cue…", { id: DELETE_TOAST });
    try {
      await deleteCue(row.id);
      toast.success("Cue deleted", { id: DELETE_TOAST });
      setDeleting(null);
      router.refresh();
    } catch {
      toast.error("Failed to delete cue", { id: DELETE_TOAST });
    } finally {
      setPending(null);
    }
  }

  async function saveText(row: CueReviewRow, text: string) {
    if (text.trim() === row.text) return;
    toast.loading("Saving cue…", { id: EDIT_TOAST });
    try {
      await updateCueText(row.id, text);
      toast.success("Cue saved", { id: EDIT_TOAST });
      router.refresh();
    } catch {
      toast.error("Failed to save cue", { id: EDIT_TOAST });
    }
  }

  if (rows.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Nothing waiting. Drafted cues appear here before they can affect what anyone is offered.
      </p>
    );
  }

  const busy = bulkPending || pending !== null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {rows.length} awaiting review. Until approved, these are excluded from search.
        </p>
        <Button
          size="sm"
          disabled={selected.size === 0 || busy}
          onClick={() =>
            approve([...selected], `${selected.size} cue${selected.size === 1 ? "" : "s"}`)
          }
        >
          {bulkPending ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
          Approve selected
        </Button>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-8" />
            <TableHead className="w-48">Technique</TableHead>
            <TableHead className="w-40">Register</TableHead>
            <TableHead>Cue</TableHead>
            <TableHead className="w-28 text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.id}>
              <TableCell>
                <input
                  type="checkbox"
                  aria-label={`Select cue for ${row.techniqueName}`}
                  checked={selected.has(row.id)}
                  onChange={() => toggle(row.id)}
                  disabled={busy}
                />
              </TableCell>
              <TableCell className="text-sm">{row.techniqueName}</TableCell>
              <TableCell>
                <Badge variant="secondary">{CUE_KIND_LABELS[row.kind]}</Badge>
              </TableCell>
              <TableCell>
                <Input
                  defaultValue={row.text}
                  disabled={busy}
                  onBlur={(event) => void saveText(row, event.target.value)}
                />
              </TableCell>
              <TableCell>
                <div className="flex items-center justify-end gap-1">
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label="Approve cue"
                    disabled={busy}
                    onClick={() => approve([row.id], "cue")}
                  >
                    {pending === row.id ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Check className="size-4" />
                    )}
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label="Delete cue"
                    disabled={busy}
                    onClick={() => setDeleting(row)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this cue?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting ? `“${deleting.text}” — ${deleting.techniqueName}.` : null} Any offers it
              already matched keep their history; only the cue goes.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleting && void remove(deleting)}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
