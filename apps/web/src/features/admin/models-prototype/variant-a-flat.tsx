"use client";

// PROTOTYPE — Variant A: real @tanstack/react-table (PresetTable, mirroring
// content-table.tsx), edit via a per-row icon button opening a Dialog +
// shadcn Form (PresetDialog — react-hook-form + zod, its own schema
// module). "New preset" (primary CTA, PageIntro.Actions) opens the same
// dialog with no preset. Default is a label next to the name, not a column.

import { useState } from "react";
import { Plus, RefreshCw, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { PageIntro } from "@repo/ui/components/page-intro";
import { Section } from "@repo/ui/components/section";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/shadcn/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/shadcn/components/ui/select";
import { PresetDialog } from "./preset-dialog";
import { PresetTable } from "./preset-table";
import {
  ALL_FEATURES,
  FEATURE_LABELS,
  LANGUAGE_MODELS,
  initialAssignments,
  initialPresets,
  type MockFeature,
  type MockPreset,
} from "./mock-data";

export function VariantA() {
  const [presets, setPresets] = useState<MockPreset[]>(initialPresets);
  const [assignments, setAssignments] = useState<Record<MockFeature, string>>(initialAssignments);
  const [syncing, setSyncing] = useState(false);

  function upsertPreset(p: MockPreset) {
    setPresets((prev) => {
      const withoutDefaultClash = p.isDefault ? prev.map((x) => ({ ...x, isDefault: false })) : prev;
      const exists = withoutDefaultClash.some((x) => x.id === p.id);
      return exists ? withoutDefaultClash.map((x) => (x.id === p.id ? p : x)) : [...withoutDefaultClash, p];
    });
  }

  function assign(feature: MockFeature, presetId: string) {
    setAssignments((prev) => ({ ...prev, [feature]: presetId }));
    toast.success(`${FEATURE_LABELS[feature]} → ${presets.find((p) => p.id === presetId)?.name}`);
  }

  async function syncModels() {
    setSyncing(true);
    toast.loading("Syncing catalog from Gateway…", { id: "sync-models" });
    await new Promise((r) => setTimeout(r, 900));
    toast.success(`Synced ${LANGUAGE_MODELS.length} models`, { id: "sync-models" });
    setSyncing(false);
  }

  return (
    <div className="flex flex-col">
      <PageIntro className="pt-0 px-0 pb-6">
        <PageIntro.Main>
          <PageIntro.Eyebrow>Admin</PageIntro.Eyebrow>
          <div className="flex w-full flex-wrap items-center justify-between gap-4">
            <PageIntro.Title>Models</PageIntro.Title>
            <PageIntro.Actions>
              <Button size="sm" variant="outline" onClick={syncModels} disabled={syncing}>
                {syncing ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : <RefreshCw className="mr-1.5 size-4" />}
                Sync models
              </Button>
              <PresetDialog
                onSave={upsertPreset}
                trigger={
                  <Button size="sm">
                    <Plus className="mr-1.5 size-4" />
                    New preset
                  </Button>
                }
              />
            </PageIntro.Actions>
          </div>
          <PageIntro.Description>
            Presets pair a Gateway model with a credit margin, and every AI feature is pointed at one.
          </PageIntro.Description>
        </PageIntro.Main>
      </PageIntro>

      <div className="flex w-full flex-col gap-6">
        <Section>
          <Section.Heading>Presets</Section.Heading>
          <PresetTable presets={presets} onSave={upsertPreset} />
        </Section>

        <Section>
          <Section.Heading>Feature assignments</Section.Heading>
          <Section.Intro>Unassigned features fall back to the default preset.</Section.Intro>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Feature</TableHead>
                <TableHead>Preset</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ALL_FEATURES.map((feature) => (
                <TableRow key={feature}>
                  <TableCell>{FEATURE_LABELS[feature]}</TableCell>
                  <TableCell>
                    <Select value={assignments[feature]} onValueChange={(v) => v && assign(feature, v)}>
                      <SelectTrigger className="w-64">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {presets.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.name} {p.isDefault && "(default)"}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Section>
      </div>
    </div>
  );
}
