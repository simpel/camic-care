"use client";

import { useState } from "react";
import NumberFlow from "@number-flow/react";
import { Check, Eye, Hand, Volume2, Wind, Sparkles, RotateCcw, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { cn } from "@repo/ui/shadcn/lib/utils";
import type { ExerciseCardProps } from "./types";

const STEPS = [
  {
    count: 5,
    sense: "See",
    icon: Eye,
    prompt: "Notice 5 objects around you (colors, textures, shapes).",
  },
  {
    count: 4,
    sense: "Feel",
    icon: Hand,
    prompt: "Notice 4 tactile sensations (feet on ground, fabric on skin).",
  },
  {
    count: 3,
    sense: "Hear",
    icon: Volume2,
    prompt: "Notice 3 ambient sounds in your environment.",
  },
  {
    count: 2,
    sense: "Smell",
    icon: Wind,
    prompt: "Notice 2 scents or imagine calming aromas.",
  },
  {
    count: 1,
    sense: "Taste",
    icon: Sparkles,
    prompt: "Notice 1 current taste or think of 1 item of gratitude.",
  },
];

export type GroundingBoardData = {
  preDistress: number;
  postDistress: number;
  completedSteps: boolean[];
  notes?: string;
};

export function Grounding54321Board({
  initialData,
  instructions,
  readOnly = false,
  onComplete,
  className,
}: ExerciseCardProps<GroundingBoardData>) {
  const [completed, setCompleted] = useState<boolean[]>(
    initialData?.completedSteps ?? new Array(STEPS.length).fill(false)
  );
  const [preDistress, setPreDistress] = useState<number>(initialData?.preDistress ?? 8);
  const [postDistress, setPostDistress] = useState<number>(initialData?.postDistress ?? 4);
  const [notes, setNotes] = useState<string>(initialData?.notes ?? "");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);

  const toggleStep = (index: number) => {
    if (readOnly) return;
    const next = [...completed];
    next[index] = !next[index];
    setCompleted(next);
  };

  const allCompleted = completed.every(Boolean);
  const distressDrop = Math.max(0, preDistress - postDistress);

  const handleReset = () => {
    if (readOnly) return;
    setCompleted(new Array(STEPS.length).fill(false));
  };

  const handleSubmit = async () => {
    if (readOnly || isSubmitting) return;
    setIsSubmitting(true);
    const toastId = toast.loading("Saving 5-4-3-2-1 Grounding record...");

    try {
      const summary = `Completed 5-4-3-2-1 Sensory Grounding: Pre-distress ${preDistress}/10 -> Post-distress ${postDistress}/10 (Drop: -${distressDrop}). Notes: "${notes || "None"}".`;
      
      if (onComplete) {
        await onComplete({
          exerciseSlug: "grounding-54321-board",
          data: { preDistress, postDistress, completedSteps: completed, notes },
          summary,
          distressDrop,
        });
      }

      toast.success("Grounding exercise completed!", { id: toastId });
      setIsSubmitted(true);
    } catch {
      toast.error("Failed to save grounding exercise.", { id: toastId });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={cn("flex flex-col gap-5 rounded-3xl border border-border/60 bg-card p-6 shadow-sm", className)}>
      <div className="flex items-center justify-between border-b border-border/40 pb-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Sensory Re-anchoring
          </span>
          <h4 className="text-base font-semibold">5-4-3-2-1 Grounding Board</h4>
        </div>
        {allCompleted && (
          <Button variant="ghost" size="sm" onClick={handleReset} className="gap-1">
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </Button>
        )}
      </div>

      {instructions && (
        <p className="rounded-2xl bg-muted/40 p-3 text-xs text-muted-foreground">
          💡 <span className="font-medium text-foreground">Guidance:</span> {instructions}
        </p>
      )}

      {/* Pre-distress slider */}
      <div className="flex flex-col gap-2 rounded-2xl bg-muted/20 p-3.5">
        <div className="flex justify-between text-xs">
          <span className="font-medium text-muted-foreground">Starting Distress Level (1-10)</span>
          <span className="font-bold text-primary"><NumberFlow value={preDistress} /> / 10</span>
        </div>
        <input
          type="range"
          min={1}
          max={10}
          disabled={readOnly}
          value={preDistress}
          onChange={(e) => setPreDistress(Number(e.target.value))}
          className="w-full accent-primary"
        />
      </div>

      {/* Interactive steps */}
      <div className="flex flex-col gap-2.5">
        {STEPS.map((step, index) => {
          const Icon = step.icon;
          const isDone = completed[index];

          return (
            <button
              key={step.sense}
              type="button"
              disabled={readOnly}
              onClick={() => toggleStep(index)}
              className={cn(
                "group flex w-full items-center justify-between gap-3.5 rounded-2xl border p-3.5 text-left transition-all duration-300",
                isDone
                  ? "border-primary/40 bg-primary/10 text-foreground"
                  : "border-border/40 bg-background/50 hover:border-border"
              )}
            >
              <div className="flex items-center gap-3">
                <div
                  className={cn(
                    "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-colors",
                    isDone
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground group-hover:bg-primary/20 group-hover:text-primary"
                  )}
                >
                  {isDone ? <Check className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
                </div>
                <div className="flex flex-col">
                  <span className="text-xs font-semibold">
                    {step.count} Things You {step.sense}
                  </span>
                  <span className="text-[11px] text-muted-foreground">{step.prompt}</span>
                </div>
              </div>
              <span className="text-[11px] font-medium text-muted-foreground">
                {isDone ? "Done" : `Step ${index + 1}`}
              </span>
            </button>
          );
        })}
      </div>

      {/* Post-distress slider & submission */}
      {allCompleted && (
        <div className="flex flex-col gap-4 border-t border-border/40 pt-4 animate-in fade-in-0 duration-300">
          <div className="flex flex-col gap-2 rounded-2xl bg-muted/20 p-3.5">
            <div className="flex justify-between text-xs">
              <span className="font-medium text-muted-foreground">Ending Distress Level (1-10)</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                <NumberFlow value={postDistress} /> / 10
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={10}
              disabled={readOnly}
              value={postDistress}
              onChange={(e) => setPostDistress(Number(e.target.value))}
              className="w-full accent-emerald-500"
            />
          </div>

          <div className="flex items-center justify-between rounded-2xl bg-accent/20 p-3.5">
            <span className="text-xs font-medium">Net Distress Drop:</span>
            <span className="text-lg font-bold text-emerald-600 dark:text-emerald-400">
              -<NumberFlow value={distressDrop} /> pts
            </span>
          </div>

          <textarea
            disabled={readOnly}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional observation (e.g., what felt most anchoring)..."
            className="min-h-[50px] w-full rounded-2xl border border-border/60 bg-background p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-primary/40"
          />

          <Button
            type="button"
            size="sm"
            disabled={readOnly || isSubmitting || isSubmitted}
            onClick={handleSubmit}
            className="gap-1.5"
          >
            {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {isSubmitted ? "Completed" : "Complete Grounding Session"}
          </Button>
        </div>
      )}
    </div>
  );
}
