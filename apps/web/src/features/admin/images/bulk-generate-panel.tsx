"use client";

import { useMemo, useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Checkbox } from "@repo/ui/shadcn/components/ui/checkbox";
import { Label } from "@repo/ui/shadcn/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/shadcn/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@repo/ui/shadcn/components/ui/table";
import {
  MODEL_CATALOG,
  MODEL_LABELS,
  estimateCostUsd,
  type ArticleImageModelId,
} from "@repo/ai/admin-image";
import { MODEL_VALUES } from "@/src/features/admin/hero-images/schema";
import { ContentImageCell } from "@/src/features/admin/content/content-image-cell";
import { generateImagesBulk, type BulkImageResult } from "./actions";
import type { ContentRecord } from "./types";

const GENERATE_TOAST = "generate-images-bulk";
const KIND_LABELS = { article: "Article", technique: "Technique" } as const;

function recordKey(record: Pick<ContentRecord, "kind" | "id">): string {
  return `${record.kind}:${record.id}`;
}

export function BulkGeneratePanel({ records }: { records: ContentRecord[] }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [model, setModel] = useState<ArticleImageModelId>("imagen-4-ultra");
  const [pending, setPending] = useState(false);
  const [lastResults, setLastResults] = useState<BulkImageResult[] | null>(null);

  const toggle = (key: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const selectAll = () => setSelected(new Set(records.map(recordKey)));
  const selectNone = () => setSelected(new Set());
  const selectMissing = () =>
    setSelected(new Set(records.filter((r) => !r.image).map(recordKey)));

  const selectedRecords = useMemo(
    () => records.filter((r) => selected.has(recordKey(r))),
    [records, selected],
  );

  const { imageCount, skippedCount } = useMemo(() => {
    const withPrompt = selectedRecords.filter((r) => r.prompt).length;
    return { imageCount: withPrompt, skippedCount: selectedRecords.length - withPrompt };
  }, [selectedRecords]);

  const estimatedCost = estimateCostUsd(model, imageCount);

  async function onSubmit() {
    if (imageCount === 0) return;
    setPending(true);
    setLastResults(null);
    toast.loading(`Generating ${imageCount} image${imageCount === 1 ? "" : "s"}…`, { id: GENERATE_TOAST });

    try {
      const { results } = await generateImagesBulk({
        subjects: selectedRecords.map((r) => ({ kind: r.kind, id: r.id })),
        model,
      });
      setLastResults(results);
      const failed = results.filter((r) => r.status === "error");
      if (failed.length === 0) {
        toast.success(`Generated ${results.length} image${results.length === 1 ? "" : "s"}.`, {
          id: GENERATE_TOAST,
        });
      } else if (failed.length === results.length) {
        toast.error("Generation failed.", { id: GENERATE_TOAST });
      } else {
        toast.error(`${failed.length} of ${results.length} images failed.`, { id: GENERATE_TOAST });
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Generation failed.", { id: GENERATE_TOAST });
    } finally {
      setPending(false);
    }
  }

  const allSelected = records.length > 0 && selected.size === records.length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Label className="text-sm">Model</Label>
          <Select value={model} onValueChange={(v) => setModel(v as ArticleImageModelId)} disabled={pending}>
            <SelectTrigger className="w-72">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MODEL_VALUES.map((modelId) => (
                <SelectItem key={modelId} value={modelId}>
                  {MODEL_LABELS[modelId as ArticleImageModelId]} · $
                  {MODEL_CATALOG[modelId as ArticleImageModelId].costPerImageUsd.toFixed(2)}/image
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col items-start gap-2 sm:items-end">
          <p className="text-sm text-muted-foreground">
            {selectedRecords.length} item{selectedRecords.length === 1 ? "" : "s"} selected · {imageCount} image
            {imageCount === 1 ? "" : "s"} · est. <span className="tabular-nums">${estimatedCost.toFixed(2)}</span>{" "}
            ({MODEL_LABELS[model]})
            {skippedCount > 0 && ` · ${skippedCount} skipped (no prompt)`}
          </p>
          <Button onClick={onSubmit} disabled={pending || imageCount === 0}>
            {pending ? <Loader2 className="animate-spin" /> : <Sparkles />}
            {pending ? "Generating…" : "Generate"}
          </Button>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={selectAll} disabled={pending}>
          Select all
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={selectMissing} disabled={pending}>
          Select missing only
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={selectNone} disabled={pending}>
          Select none
        </Button>
      </div>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <Checkbox
                  checked={allSelected}
                  onCheckedChange={(checked) => (checked ? selectAll() : selectNone())}
                  disabled={pending}
                  aria-label="Select all"
                />
              </TableHead>
              <TableHead>Title</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Prompt set</TableHead>
              <TableHead>Image</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {records.map((record) => {
              const key = recordKey(record);
              return (
                <TableRow key={key}>
                  <TableCell>
                    <Checkbox
                      checked={selected.has(key)}
                      onCheckedChange={() => toggle(key)}
                      disabled={pending}
                      aria-label={`Select ${record.title}`}
                    />
                  </TableCell>
                  <TableCell className="font-medium">{record.title}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">{KIND_LABELS[record.kind]}</Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{record.prompt ? "Yes" : "No"}</TableCell>
                  <TableCell>
                    <ContentImageCell title={record.title} image={record.image} />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {lastResults && lastResults.some((r) => r.status === "error") && (
        <ul className="flex flex-col gap-1 text-sm text-destructive">
          {lastResults
            .filter((r) => r.status === "error")
            .map((r) => (
              <li key={`${r.kind}-${r.id}`}>
                {KIND_LABELS[r.kind]}: {r.message}
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}
