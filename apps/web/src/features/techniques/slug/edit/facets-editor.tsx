"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { Technique } from "@repo/db";
import { Input } from "@repo/ui/shadcn/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/shadcn/components/ui/select";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Shimmer } from "@repo/ui/components/shimmer";
import { updateTechniqueFacets } from "./actions";
import { techniqueFacetPatchSchema, type TechniqueFacetPatch } from "./schema";

const FACET_TOAST = "technique-facets";

const MODALITIES = ["body", "thought", "behavior", "values", "relational", "narrative"] as const;
const EFFORTS = ["micro", "short", "structured", "course"] as const;
const TIERS = ["freely", "with_context", "on_request_only"] as const;
const REQUIREMENTS = [
  "privacy",
  "writing",
  "multi_step_focus",
  "physical_movement",
  "quiet_space",
] as const;

const TIER_HELP: Record<(typeof TIERS)[number], string> = {
  freely: "Safe to surface unprompted. In-the-moment coping skills.",
  with_context: "Needs the situation established first — not offered cold.",
  on_request_only: "Never offered unprompted. Reachable by browsing or by name.",
};

const EFFORT_HELP: Record<(typeof EFFORTS)[number], string> = {
  micro: "Under about 3 minutes, in the moment.",
  short: "One sitting, 5-15 minutes.",
  structured: "A worksheet, 20-40 minutes.",
  course: "Multi-session protocol.",
};

/**
 * The matching facets.
 *
 * Separate from the main form's `react-hook-form` because none of these are
 * strings: `updateTechniqueField`'s `{ [field]: value }` shape can't carry an
 * `Int`, an enum, or an enum array, which is the same reason
 * `updateArticleReadMinutes` exists as its own action.
 *
 * Pairs save together. Intensity and duration each have a min-must-not-exceed-max
 * invariant, so sending one endpoint alone would either need the server to fetch
 * the other or let an inverted range through — sending both makes the check
 * complete at the point it's made.
 */
export function FacetsEditor({ technique }: { technique: Technique }) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);

  async function save(patch: TechniqueFacetPatch, label: string, key: string) {
    const parsed = techniqueFacetPatchSchema.safeParse(patch);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? `Invalid ${label}`, { id: FACET_TOAST });
      router.refresh();
      return;
    }

    setPending(key);
    toast.loading(`Saving ${label}…`, { id: FACET_TOAST });
    try {
      await updateTechniqueFacets(technique.id, patch);
      toast.success(`${label} saved`, { id: FACET_TOAST });
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Failed to save ${label}`, {
        id: FACET_TOAST,
      });
      router.refresh();
    } finally {
      setPending(null);
    }
  }

  const requires = technique.requires;

  function toggleRequirement(value: (typeof REQUIREMENTS)[number]) {
    const next = requires.includes(value)
      ? requires.filter((item) => item !== value)
      : [...requires, value];
    void save({ requires: next }, "Requirements", "requires");
  }

  const busy = pending !== null;

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium">
            {pending === "intensity" ? <Shimmer>Distress band (0-10)</Shimmer> : "Distress band (0-10)"}
          </label>
          <div className="flex items-center gap-2">
            <Input
              type="number"
              min={0}
              max={10}
              aria-label="Minimum intensity"
              defaultValue={technique.intensityMin}
              disabled={busy}
              onBlur={(event) =>
                void save(
                  {
                    intensityMin: Number(event.target.value),
                    intensityMax: technique.intensityMax,
                  },
                  "Distress band",
                  "intensity",
                )
              }
            />
            <span className="text-muted-foreground">to</span>
            <Input
              type="number"
              min={0}
              max={10}
              aria-label="Maximum intensity"
              defaultValue={technique.intensityMax}
              disabled={busy}
              onBlur={(event) =>
                void save(
                  {
                    intensityMin: technique.intensityMin,
                    intensityMax: Number(event.target.value),
                  },
                  "Distress band",
                  "intensity",
                )
              }
            />
          </div>
          <p className="text-xs text-muted-foreground">
            A soft re-rank signal, never a filter — the number it&rsquo;s compared against is the
            model&rsquo;s read of a conversation and can be wrong.
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium">
            {pending === "duration" ? <Shimmer>Duration (minutes)</Shimmer> : "Duration (minutes)"}
          </label>
          <div className="flex items-center gap-2">
            <Input
              type="number"
              min={1}
              aria-label="Shortest duration"
              defaultValue={technique.durationMinutesMin}
              disabled={busy}
              onBlur={(event) =>
                void save(
                  {
                    durationMinutesMin: Number(event.target.value),
                    durationMinutesMax: technique.durationMinutesMax,
                  },
                  "Duration",
                  "duration",
                )
              }
            />
            <span className="text-muted-foreground">to</span>
            <Input
              type="number"
              min={1}
              aria-label="Longest duration"
              defaultValue={technique.durationMinutesMax}
              disabled={busy}
              onBlur={(event) =>
                void save(
                  {
                    durationMinutesMin: technique.durationMinutesMin,
                    durationMinutesMax: Number(event.target.value),
                  },
                  "Duration",
                  "duration",
                )
              }
            />
          </div>
          <p className="text-xs text-muted-foreground">
            A <em>hard</em> filter when someone states their time. Be honest about the lower bound:
            it decides whether this can appear at all.
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium">
            {pending === "modality" ? <Shimmer>Modality</Shimmer> : "Modality"}
          </label>
          <Select
            value={technique.modality}
            disabled={busy}
            onValueChange={(value) =>
              void save(
                { modality: value as (typeof MODALITIES)[number] },
                "Modality",
                "modality",
              )
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MODALITIES.map((item) => (
                <SelectItem key={item} value={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium">
            {pending === "effort" ? <Shimmer>Effort</Shimmer> : "Effort"}
          </label>
          <Select
            value={technique.effort}
            disabled={busy}
            onValueChange={(value) =>
              void save({ effort: value as (typeof EFFORTS)[number] }, "Effort", "effort")
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {EFFORTS.map((item) => (
                <SelectItem key={item} value={item}>
                  {item} — {EFFORT_HELP[item]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <label className="text-sm font-medium">
          {pending === "proactiveTier" ? <Shimmer>Proactive tier</Shimmer> : "Proactive tier"}
        </label>
        <Select
          value={technique.proactiveTier}
          disabled={busy}
          onValueChange={(value) =>
            void save(
              { proactiveTier: value as (typeof TIERS)[number] },
              "Proactive tier",
              "proactiveTier",
            )
          }
        >
          <SelectTrigger className="max-w-md">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TIERS.map((item) => (
              <SelectItem key={item} value={item}>
                {item}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">{TIER_HELP[technique.proactiveTier]}</p>
        <p className="text-xs text-muted-foreground">
          The clinical judgement that lets the suggestion gate run at a low threshold. Moving a
          technique to <code>freely</code> means it can arrive uninvited on thin signal — read the
          contraindications before you do.
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <label className="text-sm font-medium">
          {pending === "requires" ? <Shimmer>Requires</Shimmer> : "Requires"}
        </label>
        <div className="flex flex-wrap gap-1.5">
          {REQUIREMENTS.map((item) => (
            <Button
              key={item}
              type="button"
              size="sm"
              variant={requires.includes(item) ? "default" : "outline"}
              className="text-xs"
              disabled={busy}
              onClick={() => toggleRequirement(item)}
            >
              {item.replace(/_/g, " ")}
            </Button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          What someone must be able to do to attempt this at all — distinct from a clinical
          contraindication, whose nuance stays in prose.
        </p>
      </div>
    </div>
  );
}
