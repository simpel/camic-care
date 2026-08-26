"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { TechniqueCue } from "@repo/db";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Input } from "@repo/ui/shadcn/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/shadcn/components/ui/select";
import {
  createCue,
  deleteCue,
  updateCueText,
  updateCueWeight,
} from "@/src/features/admin/cues/actions";
import {
  AUTHORABLE_CUE_KINDS,
  CUE_KIND_HINTS,
  CUE_KIND_LABELS,
  CUE_KIND_ORDER,
  CUE_ORIGIN_LABELS,
  type AuthorableCueKind,
} from "@/src/features/admin/cues/types";

const CUE_TOAST = "technique-cue";

/**
 * Per-technique cue editing.
 *
 * The catalogue-wide view at `/admin/cues` answers "which cues earn their keep"
 * and works the review queue; this answers "does *this* technique have the
 * coverage it needs", which is a question about one technique's set and is why
 * both surfaces exist. They share the same server actions, so behaviour can't
 * diverge between them.
 *
 * `projected` cues render read-only. They're regenerated from
 * `indications`/`tagline`/`bestForSummary` on every seed run, so an edit here
 * would be silently reverted — the fix is to edit the prose they derive from,
 * which is on this same page.
 */
export function CuesEditor({
  techniqueId,
  cues,
}: {
  techniqueId: string;
  cues: TechniqueCue[];
}) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [newKind, setNewKind] = useState<AuthorableCueKind>("utterance");
  const [newText, setNewText] = useState("");

  const busy = pending !== null;

  async function run(key: string, label: string, work: () => Promise<void>) {
    setPending(key);
    toast.loading(`${label}…`, { id: CUE_TOAST });
    try {
      await work();
      toast.success(`${label.replace(/ing\b/, "ed")}`, { id: CUE_TOAST });
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Failed: ${label}`, { id: CUE_TOAST });
    } finally {
      setPending(null);
    }
  }

  async function add() {
    const text = newText.trim();
    if (!text) return;
    await run("new", "Adding cue", async () => {
      await createCue({ techniqueId, kind: newKind, text });
      setNewText("");
    });
  }

  const authored = cues.filter((cue) => cue.origin !== "projected");
  const projected = cues.filter((cue) => cue.origin === "projected");

  /** Registers with no cue at all. Surfaced because that gap is the whole reason
   * cues have a `kind`: every technique used to have only well-formed sentences
   * and nothing in the shapes real messages most often arrive in. */
  const missing = AUTHORABLE_CUE_KINDS.filter(
    (kind) => !authored.some((cue) => cue.kind === kind),
  );

  return (
    <div className="flex flex-col gap-5">
      {missing.length > 0 && (
        <p className="text-xs text-muted-foreground">
          No cues yet for:{" "}
          {missing.map((kind) => CUE_KIND_LABELS[kind].toLowerCase()).join(", ")}. Real messages
          arrive in those shapes at least as often as in full sentences.
        </p>
      )}

      {CUE_KIND_ORDER.filter((kind) => authored.some((cue) => cue.kind === kind)).map((kind) => (
        <div key={kind} className="flex flex-col gap-2">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {CUE_KIND_LABELS[kind]}
          </p>
          {authored
            .filter((cue) => cue.kind === kind)
            .map((cue) => (
              <div key={cue.id} className="flex items-center gap-1.5">
                <Input
                  defaultValue={cue.text}
                  disabled={busy}
                  onBlur={(event) => {
                    if (event.target.value.trim() === cue.text) return;
                    void run(cue.id, "Saving cue", () =>
                      updateCueText(cue.id, event.target.value),
                    );
                  }}
                />
                <Input
                  type="number"
                  step="0.1"
                  min="0.1"
                  max="1"
                  aria-label="Weight"
                  className="w-28"
                  defaultValue={String(Number(cue.weight))}
                  disabled={busy}
                  onBlur={(event) => {
                    const next = Number(event.target.value);
                    if (!Number.isFinite(next) || next === Number(cue.weight)) return;
                    void run(cue.id, "Saving weight", () => updateCueWeight(cue.id, next));
                  }}
                />
                <Badge variant="outline" className="shrink-0 text-[10px]">
                  {CUE_ORIGIN_LABELS[cue.origin]}
                </Badge>
                {!cue.reviewedAt && (
                  <Badge variant="secondary" className="shrink-0 text-[10px]">
                    unreviewed
                  </Badge>
                )}
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Delete cue"
                  disabled={busy}
                  onClick={() => void run(cue.id, "Deleting cue", () => deleteCue(cue.id))}
                >
                  {pending === cue.id ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Trash2 className="size-4" />
                  )}
                </Button>
              </div>
            ))}
        </div>
      ))}

      <div className="flex flex-col gap-2 border-t border-border/40 pt-4">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Add a cue</p>
        <div className="flex items-start gap-1.5">
          <Select
            value={newKind}
            disabled={busy}
            onValueChange={(value) => setNewKind(value as AuthorableCueKind)}
          >
            <SelectTrigger className="w-52 shrink-0">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {AUTHORABLE_CUE_KINDS.map((kind) => (
                <SelectItem key={kind} value={kind}>
                  {CUE_KIND_LABELS[kind]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            value={newText}
            placeholder="What someone might write…"
            disabled={busy}
            onChange={(event) => setNewText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void add();
              }
            }}
          />
          <Button type="button" disabled={busy || !newText.trim()} onClick={() => void add()}>
            {pending === "new" ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Plus className="size-4" />
            )}
            Add
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">{CUE_KIND_HINTS[newKind]}</p>
        <p className="text-xs text-muted-foreground">
          Added cues are reviewed immediately and embedded on save — someone typing one has by
          definition read it. They also survive reseeding, unlike seeded cues.
        </p>
      </div>

      {projected.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-border/40 pt-4">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Projected from this technique&rsquo;s prose ({projected.length})
          </p>
          <ul className="flex flex-col gap-1">
            {projected.map((cue) => (
              <li key={cue.id} className="text-xs text-muted-foreground">
                <span className="mr-1.5 opacity-60">[{CUE_KIND_LABELS[cue.kind]}]</span>
                {cue.text}
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">
            Read-only: regenerated from indications, tagline and best-for on every seed run. To
            change these, change that prose above.
          </p>
        </div>
      )}
    </div>
  );
}
