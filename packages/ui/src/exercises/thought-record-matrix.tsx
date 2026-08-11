"use client";

import { useState } from "react";
import NumberFlow from "@number-flow/react";
import { ArrowLeft, ArrowRight, Check, Sparkles, Brain, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { cn } from "@repo/ui/shadcn/lib/utils";
import type { ExerciseCardProps } from "./types";

const DISTORTION_OPTIONS = [
  { id: "all-or-nothing", label: "All-or-Nothing Thinking", desc: "Black and white categories without gray areas." },
  { id: "catastrophizing", label: "Catastrophizing", desc: "Expecting the worst possible outcome." },
  { id: "mind-reading", label: "Mind Reading", desc: "Assuming you know what others are thinking." },
  { id: "emotional-reasoning", label: "Emotional Reasoning", desc: "Feeling it must be true because it feels intense." },
  { id: "overgeneralization", label: "Overgeneralization", desc: "Viewing a single negative event as a never-ending pattern." },
  { id: "should-statements", label: "Should / Must Statements", desc: "Holding rigid rules for self or others." },
];

export type ThoughtRecordData = {
  situation: string;
  automaticThought: string;
  initialDistress: number;
  distortions: string[];
  evidenceFor: string;
  evidenceAgainst: string;
  balancedThought: string;
  reratedDistress: number;
};

export function ThoughtRecordMatrix({
  initialData,
  instructions,
  readOnly = false,
  onComplete,
  className,
}: ExerciseCardProps<ThoughtRecordData>) {
  const [step, setStep] = useState<number>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);

  const [formData, setFormData] = useState<ThoughtRecordData>({
    situation: initialData?.situation ?? "",
    automaticThought: initialData?.automaticThought ?? "",
    initialDistress: initialData?.initialDistress ?? 70,
    distortions: initialData?.distortions ?? [],
    evidenceFor: initialData?.evidenceFor ?? "",
    evidenceAgainst: initialData?.evidenceAgainst ?? "",
    balancedThought: initialData?.balancedThought ?? "",
    reratedDistress: initialData?.reratedDistress ?? 30,
  });

  const updateField = <K extends keyof ThoughtRecordData>(key: K, value: ThoughtRecordData[K]) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  const toggleDistortion = (id: string) => {
    setFormData((prev) => {
      const exists = prev.distortions.includes(id);
      return {
        ...prev,
        distortions: exists
          ? prev.distortions.filter((d) => d !== id)
          : [...prev.distortions, id],
      };
    });
  };

  const distressDrop = Math.max(0, formData.initialDistress - formData.reratedDistress);

  const handleSubmit = async () => {
    if (readOnly || isSubmitting) return;
    setIsSubmitting(true);
    const toastId = toast.loading("Saving CBT Thought Record...");

    try {
      const summary = `CBT Thought Record: Reframed "${formData.automaticThought.slice(0, 40)}..." into balanced thought "${formData.balancedThought.slice(0, 40)}...". Distress dropped from ${formData.initialDistress} to ${formData.reratedDistress} (-${distressDrop}).`;
      
      if (onComplete) {
        await onComplete({
          exerciseSlug: "thought-record-matrix",
          data: formData,
          summary,
          distressDrop,
        });
      }

      toast.success("Thought Record completed!", { id: toastId });
      setIsSubmitted(true);
    } catch {
      toast.error("Failed to save exercise submission.", { id: toastId });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={cn("flex flex-col gap-5 rounded-3xl border border-border/60 bg-card p-6 shadow-sm", className)}>
      <div className="flex items-center justify-between border-b border-border/40 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Brain className="h-5 w-5" />
          </div>
          <div>
            <h4 className="text-base font-semibold">CBT Thought Record Matrix</h4>
            <p className="text-xs text-muted-foreground">Identify distortions & generate balanced perspectives</p>
          </div>
        </div>
        <div className="text-xs font-medium text-muted-foreground">
          Step {step} of 4
        </div>
      </div>

      {instructions && (
        <p className="rounded-2xl bg-muted/40 p-3 text-xs text-muted-foreground">
          💡 <span className="font-medium text-foreground">Guidance:</span> {instructions}
        </p>
      )}

      {/* Step 1: Situation & Automatic Thought */}
      {step === 1 && (
        <div className="flex flex-col gap-4 animate-in fade-in-0 duration-300">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              1. Situation / Trigger
            </label>
            <textarea
              disabled={readOnly}
              value={formData.situation}
              onChange={(e) => updateField("situation", e.target.value)}
              placeholder="What happened? Where were you, and who were you with?"
              className="min-h-[70px] w-full rounded-2xl border border-border/60 bg-background p-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              2. Automatic Thought
            </label>
            <textarea
              disabled={readOnly}
              value={formData.automaticThought}
              onChange={(e) => updateField("automaticThought", e.target.value)}
              placeholder="What negative thought ran through your mind?"
              className="min-h-[70px] w-full rounded-2xl border border-border/60 bg-background p-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex justify-between text-xs">
              <span className="font-semibold text-muted-foreground">Initial Distress Intensity</span>
              <span className="font-bold text-primary"><NumberFlow value={formData.initialDistress} /> / 100</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              disabled={readOnly}
              value={formData.initialDistress}
              onChange={(e) => updateField("initialDistress", Number(e.target.value))}
              className="w-full accent-primary"
            />
          </div>
        </div>
      )}

      {/* Step 2: Cognitive Distortions */}
      {step === 2 && (
        <div className="flex flex-col gap-3 animate-in fade-in-0 duration-300">
          <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Select Cognitive Distortions
          </label>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {DISTORTION_OPTIONS.map((item) => {
              const selected = formData.distortions.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={readOnly}
                  onClick={() => toggleDistortion(item.id)}
                  className={cn(
                    "flex flex-col gap-1 rounded-2xl border p-3 text-left transition-all duration-200",
                    selected
                      ? "border-primary bg-primary/10 text-foreground"
                      : "border-border/60 bg-background/50 hover:border-border"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">{item.label}</span>
                    {selected && <Check className="h-4 w-4 text-primary" />}
                  </div>
                  <span className="text-[11px] text-muted-foreground">{item.desc}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Step 3: Evidence For & Against */}
      {step === 3 && (
        <div className="flex flex-col gap-4 animate-in fade-in-0 duration-300">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Evidence Supporting Thought
            </label>
            <textarea
              disabled={readOnly}
              value={formData.evidenceFor}
              onChange={(e) => updateField("evidenceFor", e.target.value)}
              placeholder="What facts support this thought?"
              className="min-h-[60px] w-full rounded-2xl border border-border/60 bg-background p-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Evidence Contrary to Thought
            </label>
            <textarea
              disabled={readOnly}
              value={formData.evidenceAgainst}
              onChange={(e) => updateField("evidenceAgainst", e.target.value)}
              placeholder="What facts contradict or challenge this thought?"
              className="min-h-[60px] w-full rounded-2xl border border-border/60 bg-background p-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>
        </div>
      )}

      {/* Step 4: Alternative Balanced Thought & Re-rating */}
      {step === 4 && (
        <div className="flex flex-col gap-4 animate-in fade-in-0 duration-300">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Alternative / Balanced Thought
            </label>
            <textarea
              disabled={readOnly}
              value={formData.balancedThought}
              onChange={(e) => updateField("balancedThought", e.target.value)}
              placeholder="What is a more realistic, compassionate, and balanced perspective?"
              className="min-h-[80px] w-full rounded-2xl border border-border/60 bg-background p-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex justify-between text-xs">
              <span className="font-semibold text-muted-foreground">Re-rated Distress Level</span>
              <span className="font-bold text-primary"><NumberFlow value={formData.reratedDistress} /> / 100</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              disabled={readOnly}
              value={formData.reratedDistress}
              onChange={(e) => updateField("reratedDistress", Number(e.target.value))}
              className="w-full accent-primary"
            />
          </div>

          <div className="flex items-center justify-between rounded-2xl bg-accent/20 p-4">
            <div className="flex flex-col">
              <span className="text-xs text-muted-foreground">Total Distress Drop</span>
              <span className="text-xl font-bold text-emerald-600 dark:text-emerald-400">
                -<NumberFlow value={distressDrop} /> pts
              </span>
            </div>
            <Sparkles className="h-6 w-6 text-primary" />
          </div>
        </div>
      )}

      {/* Controls */}
      <div className="flex items-center justify-between border-t border-border/40 pt-4">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={step === 1 || isSubmitting}
          onClick={() => setStep((s) => s - 1)}
          className="gap-1.5"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </Button>

        {step < 4 ? (
          <Button
            type="button"
            size="sm"
            onClick={() => setStep((s) => s + 1)}
            className="gap-1.5"
          >
            Next <ArrowRight className="h-4 w-4" />
          </Button>
        ) : (
          <Button
            type="button"
            size="sm"
            disabled={readOnly || isSubmitting || isSubmitted || !formData.balancedThought.trim()}
            onClick={handleSubmit}
            className="gap-1.5"
          >
            {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {isSubmitted ? "Completed" : "Submit Thought Record"}
          </Button>
        )}
      </div>
    </div>
  );
}
