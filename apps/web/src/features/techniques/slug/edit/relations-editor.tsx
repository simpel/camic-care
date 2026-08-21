"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { RelationKind } from "@repo/db";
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
import { addTechniqueRelation, removeTechniqueRelation } from "./actions";

const RELATION_TOAST = "technique-relation";

const KINDS = [
  "de_escalates_to",
  "escalates_to",
  "alternative_to",
  "follows",
  "prerequisite_of",
] as const;

/** What each edge means, phrased from this technique's point of view. Getting
 * the direction wrong is the easy mistake here, and it produces a card that
 * sends someone the wrong way. */
const KIND_HELP: Record<RelationKind, string> = {
  de_escalates_to: "Hand off to this once arousal drops enough",
  escalates_to: "Go to this instead when this one is too much",
  alternative_to: "Addresses the same situation a different way",
  follows: "The natural next exercise after this completes",
  prerequisite_of: "Should generally be done before this",
};

/** Only the three that mean "try this instead" reach a search result — see
 * `attachAlternatives`. `follows` and `prerequisite_of` describe sequencing and
 * would mislead on a card offering a choice right now, so the editor says which
 * is which rather than leaving it to be discovered. */
const SHOWN_ON_CARDS: RelationKind[] = ["alternative_to", "de_escalates_to", "escalates_to"];

export type RelationRow = {
  toId: string;
  toSlug: string;
  toName: string;
  kind: RelationKind;
  note: string | null;
};

export function RelationsEditor({
  techniqueId,
  relations,
  options,
}: {
  techniqueId: string;
  relations: RelationRow[];
  /** Every other technique, for the picker. */
  options: { slug: string; name: string }[];
}) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [kind, setKind] = useState<RelationKind>("alternative_to");
  const [toSlug, setToSlug] = useState("");
  const [note, setNote] = useState("");

  const busy = pending !== null;

  async function add() {
    if (!toSlug) return;
    setPending("new");
    toast.loading("Adding relation…", { id: RELATION_TOAST });
    try {
      await addTechniqueRelation({ fromId: techniqueId, toSlug, kind, note });
      toast.success("Relation added", { id: RELATION_TOAST });
      setToSlug("");
      setNote("");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add relation", {
        id: RELATION_TOAST,
      });
    } finally {
      setPending(null);
    }
  }

  async function remove(row: RelationRow) {
    const key = `${row.toId}-${row.kind}`;
    setPending(key);
    toast.loading("Removing relation…", { id: RELATION_TOAST });
    try {
      await removeTechniqueRelation({ fromId: techniqueId, toId: row.toId, kind: row.kind });
      toast.success("Relation removed", { id: RELATION_TOAST });
      router.refresh();
    } catch {
      toast.error("Failed to remove relation", { id: RELATION_TOAST });
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {relations.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No relations. Without them a search result can&rsquo;t say &ldquo;if this is too much, try
          X&rdquo;, so the model has only rank to go on among near-identical candidates.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {relations.map((row) => {
            const key = `${row.toId}-${row.kind}`;
            return (
              <div key={key} className="flex items-start gap-2 text-sm">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="secondary" className="text-[10px]">
                      {row.kind}
                    </Badge>
                    <span className="font-medium">{row.toName}</span>
                    {SHOWN_ON_CARDS.includes(row.kind) && (
                      <Badge variant="outline" className="text-[10px]">
                        shown on cards
                      </Badge>
                    )}
                  </div>
                  {row.note && <p className="text-xs text-muted-foreground">{row.note}</p>}
                </div>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Remove relation"
                  disabled={busy}
                  onClick={() => void remove(row)}
                >
                  {pending === key ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Trash2 className="size-4" />
                  )}
                </Button>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex flex-col gap-2 border-t border-border/40 pt-4">
        <div className="flex flex-wrap items-start gap-1.5">
          <Select
            value={kind}
            disabled={busy}
            onValueChange={(value) => setKind(value as RelationKind)}
          >
            <SelectTrigger className="w-52 shrink-0">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {KINDS.map((item) => (
                <SelectItem key={item} value={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={toSlug}
            disabled={busy}
            // Base UI hands back `null` when the selection is cleared; the
            // empty string is what keeps the Add button's disabled check simple.
            onValueChange={(value) => setToSlug(value ?? "")}
          >
            <SelectTrigger className="w-64 shrink-0">
              <SelectValue placeholder="Technique…" />
            </SelectTrigger>
            <SelectContent>
              {options.map((item) => (
                <SelectItem key={item.slug} value={item.slug}>
                  {item.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            value={note}
            placeholder="When this applies, in your words…"
            disabled={busy}
            onChange={(event) => setNote(event.target.value)}
          />
          <Button type="button" disabled={busy || !toSlug} onClick={() => void add()}>
            {pending === "new" ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Plus className="size-4" />
            )}
            Add
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">{KIND_HELP[kind]}.</p>
        <p className="text-xs text-muted-foreground">
          The note is what a search result carries as its reason, so write the condition rather than
          the conclusion — &ldquo;when arousal is too high for multi-step instructions&rdquo;, not
          &ldquo;better option&rdquo;.
        </p>
      </div>
    </div>
  );
}
