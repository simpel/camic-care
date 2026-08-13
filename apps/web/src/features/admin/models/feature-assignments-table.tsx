"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { Feature } from "@repo/ai";
import { GATED_FEATURES, isSafetyReviewedModel } from "@repo/ai/model-safety";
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
import { ADMIN_FEATURE_LABELS } from "./feature-labels";
import type { PresetRow } from "./types";

const ASSIGNMENT_TOAST = "feature-assignment";

/** Plain shadcn `Table`, not `@tanstack/react-table` (issue #164 — no
 * sorting/filtering to justify the heavier table here, unlike the presets
 * table). Every row's `Select` fires immediately `onValueChange`, per this
 * repo's save-on-blur convention for toggle/select controls. `assignments`
 * is pre-resolved server-side to each feature's *effective* preset id
 * (its own assignment, or the default preset's id when unassigned) — so
 * the control always shows a real selection, never a blank.
 *
 * A gated feature's (`GATED_FEATURES`, issue #188) row only lists presets
 * backed by a safety-reviewed model — an admin can't even attempt an
 * unreviewed assignment through this picker. This is the UI half only:
 * the real enforcement is the 400 `PUT /api/admin/models/assignments/
 * [feature]` returns for a non-allowlisted preset (see
 * `packages/ai/src/model-safety.ts`), which still fires here as the error
 * toast below if this filter and that check ever disagree. */
export function FeatureAssignmentsTable({
  features,
  presets,
  assignments,
}: {
  features: Feature[];
  presets: PresetRow[];
  assignments: Record<Feature, string>;
}) {
  const router = useRouter();
  const [pending, setPending] = useState<Feature | null>(null);

  async function assign(feature: Feature, presetId: string) {
    setPending(feature);
    const presetName = presets.find((p) => p.id === presetId)?.name ?? presetId;
    toast.loading(`${ADMIN_FEATURE_LABELS[feature]} → ${presetName}…`, { id: ASSIGNMENT_TOAST });
    try {
      const response = await fetch(`/api/admin/models/assignments/${feature}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ presetId }),
      });
      if (!response.ok) {
        const body = await response.json();
        throw new Error(body.error || "Failed to update assignment");
      }
      toast.success(`${ADMIN_FEATURE_LABELS[feature]} → ${presetName}`, { id: ASSIGNMENT_TOAST });
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to update assignment", {
        id: ASSIGNMENT_TOAST,
      });
    } finally {
      setPending(null);
    }
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Feature</TableHead>
          <TableHead className="text-right">Preset</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {features.map((feature) => {
          const isGated = GATED_FEATURES.has(feature);
          const selectablePresets = isGated
            ? presets.filter((p) => isSafetyReviewedModel(feature, p.gatewayModelId))
            : presets;
          return (
            <TableRow key={feature}>
              <TableCell>{ADMIN_FEATURE_LABELS[feature]}</TableCell>
              <TableCell>
                <Select
                  value={assignments[feature]}
                  onValueChange={(v) => v && assign(feature, v)}
                  disabled={pending === feature}
                >
                  <SelectTrigger className="ml-auto w-64">
                    <SelectValue>
                      {(value: string | null) => presets.find((p) => p.id === value)?.name ?? ""}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {selectablePresets.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name} {p.isDefault && "(default)"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
