"use client";

import { useState } from "react";
import NumberFlow from "@number-flow/react";
import { Flame, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { cn } from "@repo/ui/shadcn/lib/utils";
import type { ExerciseCardProps } from "./types";

export type SudsThermometerData = {
  preSuds: number;
  postSuds: number;
  trigger?: string;
  copingUsed?: string;
};

function sudsZone(val: number): { label: string; color: string } {
  if (val <= 20) return { label: "Mild / Calm", color: "text-emerald-500 bg-emerald-500/10 border-emerald-500/30" };
  if (val <= 50) return { label: "Moderate Stress", color: "text-amber-500 bg-amber-500/10 border-amber-500/30" };
  if (val <= 80) return { label: "High Distress", color: "text-orange-500 bg-orange-500/10 border-orange-500/30" };
  return { label: "Severe / Overwhelmed", color: "text-rose-500 bg-rose-500/10 border-rose-500/30" };
}

export function SudsDistressThermometer({
  initialData,
  instructions,
  readOnly = false,
  onComplete,
  className,
}: ExerciseCardProps<SudsThermometerData>) {
  const [preSuds, setPreSuds] = useState<number>(initialData?.preSuds ?? 75);
  const [postSuds, setPostSuds] = useState<number>(initialData?.postSuds ?? 35);
  const [trigger, setTrigger] = useState<string>(initialData?.trigger ?? "");
  const [copingUsed, setCopingUsed] = useState<string>(initialData?.copingUsed ?? "");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);

  const preZone = sudsZone(preSuds);
  const postZone = sudsZone(postSuds);
  const distressDrop = Math.max(0, preSuds - postSuds);

  const handleSubmit = async () => {
    if (readOnly || isSubmitting) return;
    setIsSubmitting(true);
    const toastId = toast.loading("Saving SUDs Distress Assessment...");

    try {
      const summary = `SUDs Distress Assessment: Pre-SUDs ${preSuds} (${preZone.label}) -> Post-SUDs ${postSuds} (${postZone.label}). Net Drop: -${distressDrop} pts. Trigger: "${trigger || "Not specified"}". Coping used: "${copingUsed || "Not specified"}".`;
      
      if (onComplete) {
        await onComplete({
          exerciseSlug: "suds-distress-thermometer",
          data: { preSuds, postSuds, trigger, copingUsed },
          summary,
          distressDrop,
        });
      }

      toast.success("Distress assessment saved!", { id: toastId });
      setIsSubmitted(true);
    } catch {
      toast.error("Failed to save distress assessment.", { id: toastId });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={cn("flex flex-col gap-5 rounded-3xl border border-border/60 bg-card p-6 shadow-sm", className)}>
      <div className="flex items-center justify-between border-b border-border/40 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500/10 text-orange-500">
            <Flame className="h-5 w-5" />
          </div>
          <div>
            <h4 className="text-base font-semibold">SUDs Distress Thermometer</h4>
            <p className="text-xs text-muted-foreground">Subjective Units of Distress Scale (0-100)</p>
          </div>
        </div>
      </div>

      {instructions && (
        <p className="rounded-2xl bg-muted/40 p-3 text-xs text-muted-foreground">
          💡 <span className="font-medium text-foreground">Guidance:</span> {instructions}
        </p>
      )}

      {/* Trigger & Coping input */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Trigger / Stressor
          </label>
          <input
            type="text"
            disabled={readOnly}
            value={trigger}
            onChange={(e) => setTrigger(e.target.value)}
            placeholder="e.g., Upcoming performance review"
            className="w-full rounded-2xl border border-border/60 bg-background p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Coping Strategy Applied
          </label>
          <input
            type="text"
            disabled={readOnly}
            value={copingUsed}
            onChange={(e) => setCopingUsed(e.target.value)}
            placeholder="e.g., Diaphragmatic breathing & ground walk"
            className="w-full rounded-2xl border border-border/60 bg-background p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
        </div>
      </div>

      {/* Thermometers Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {/* Pre-SUDs */}
        <div className="flex flex-col gap-3 rounded-2xl border border-border/40 bg-muted/20 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">Pre-Exposure SUDs</span>
            <span className={cn("rounded-lg border px-2 py-0.5 text-[11px] font-semibold", preZone.color)}>
              {preZone.label}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-2xl font-extrabold text-foreground">
              <NumberFlow value={preSuds} />
            </span>
            <span className="text-xs text-muted-foreground">/ 100</span>
          </div>

          <input
            type="range"
            min={0}
            max={100}
            disabled={readOnly}
            value={preSuds}
            onChange={(e) => setPreSuds(Number(e.target.value))}
            className="w-full accent-orange-500"
          />
        </div>

        {/* Post-SUDs */}
        <div className="flex flex-col gap-3 rounded-2xl border border-border/40 bg-muted/20 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">Post-Exposure SUDs</span>
            <span className={cn("rounded-lg border px-2 py-0.5 text-[11px] font-semibold", postZone.color)}>
              {postZone.label}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
              <NumberFlow value={postSuds} />
            </span>
            <span className="text-xs text-muted-foreground">/ 100</span>
          </div>

          <input
            type="range"
            min={0}
            max={100}
            disabled={readOnly}
            value={postSuds}
            onChange={(e) => setPostSuds(Number(e.target.value))}
            className="w-full accent-emerald-500"
          />
        </div>
      </div>

      {/* Distress Reduction Display */}
      <div className="flex items-center justify-between rounded-2xl bg-accent/20 p-4">
        <div className="flex flex-col">
          <span className="text-xs text-muted-foreground">Total Distress Reduction</span>
          <span className="text-xl font-bold text-emerald-600 dark:text-emerald-400">
            -<NumberFlow value={distressDrop} /> SUDs points
          </span>
        </div>
        <Sparkles className="h-6 w-6 text-primary" />
      </div>

      <Button
        type="button"
        size="sm"
        disabled={readOnly || isSubmitting || isSubmitted}
        onClick={handleSubmit}
        className="gap-1.5"
      >
        {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
        {isSubmitted ? "Assessment Saved" : "Save Distress Thermometer"}
      </Button>
    </div>
  );
}
