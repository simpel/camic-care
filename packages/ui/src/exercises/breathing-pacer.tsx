"use client";

import { useState, useEffect } from "react";
import NumberFlow from "@number-flow/react";
import { Play, Pause, RotateCcw, Wind, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { cn } from "@repo/ui/shadcn/lib/utils";
import type { ExerciseCardProps } from "./types";

const PRESETS = [
  { id: "box", name: "Box Breathing (4-4-4-4)", inhale: 4, holdIn: 4, exhale: 4, holdOut: 4 },
  { id: "diaphragmatic", name: "4-7-8 Relaxing Breath", inhale: 4, holdIn: 7, exhale: 8, holdOut: 0 },
  { id: "paced", name: "Coherence (5-5)", inhale: 5, holdIn: 0, exhale: 5, holdOut: 0 },
];

export type BreathingPacerData = {
  presetId: string;
  cyclesCompleted: number;
  preDistress: number;
  postDistress: number;
};

export function BreathingPacer({
  initialData,
  instructions,
  readOnly = false,
  onComplete,
  className,
}: ExerciseCardProps<BreathingPacerData>) {
  const [selectedPreset, setSelectedPreset] = useState(PRESETS[0]!);
  const [isActive, setIsActive] = useState(false);
  const [phase, setPhase] = useState<"Inhale" | "Hold" | "Exhale" | "Pause">("Inhale");
  const [secondsInPhase, setSecondsInPhase] = useState(0);
  const [cyclesCompleted, setCyclesCompleted] = useState(initialData?.cyclesCompleted ?? 0);
  const [preDistress, setPreDistress] = useState(initialData?.preDistress ?? 7);
  const [postDistress, setPostDistress] = useState(initialData?.postDistress ?? 3);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);

  useEffect(() => {
    let timer: NodeJS.Timeout | null = null;

    if (isActive) {
      timer = setInterval(() => {
        setSecondsInPhase((prevSec) => {
          let currentPhaseDuration = selectedPreset.inhale;
          if (phase === "Inhale") currentPhaseDuration = selectedPreset.inhale;
          else if (phase === "Hold") currentPhaseDuration = selectedPreset.holdIn || selectedPreset.holdOut;
          else if (phase === "Exhale") currentPhaseDuration = selectedPreset.exhale;
          else if (phase === "Pause") currentPhaseDuration = selectedPreset.holdOut;

          if (prevSec + 1 >= currentPhaseDuration) {
            // Cycle phase transition
            if (phase === "Inhale") {
              if (selectedPreset.holdIn > 0) setPhase("Hold");
              else setPhase("Exhale");
            } else if (phase === "Hold") {
              setPhase("Exhale");
            } else if (phase === "Exhale") {
              if (selectedPreset.holdOut > 0) setPhase("Pause");
              else {
                setPhase("Inhale");
                setCyclesCompleted((c) => c + 1);
              }
            } else if (phase === "Pause") {
              setPhase("Inhale");
              setCyclesCompleted((c) => c + 1);
            }
            return 0;
          }
          return prevSec + 1;
        });
      }, 1000);
    }

    return () => {
      if (timer) clearInterval(timer);
    };
  }, [isActive, phase, selectedPreset]);

  const handleToggle = () => {
    if (readOnly) return;
    setIsActive(!isActive);
  };

  const handleReset = () => {
    if (readOnly) return;
    setIsActive(false);
    setPhase("Inhale");
    setSecondsInPhase(0);
    setCyclesCompleted(0);
  };

  const distressDrop = Math.max(0, preDistress - postDistress);

  const handleSubmit = async () => {
    if (readOnly || isSubmitting) return;
    setIsSubmitting(true);
    const toastId = toast.loading("Saving Breathing Pacer session...");

    try {
      const summary = `Completed ${cyclesCompleted} cycles of ${selectedPreset.name}. Pre-distress ${preDistress}/10 -> Post-distress ${postDistress}/10 (Drop: -${distressDrop}).`;
      
      if (onComplete) {
        await onComplete({
          exerciseSlug: "breathing-pacer",
          data: {
            presetId: selectedPreset.id,
            cyclesCompleted,
            preDistress,
            postDistress,
          },
          summary,
          distressDrop,
        });
      }

      toast.success("Breathing session completed!", { id: toastId });
      setIsSubmitted(true);
    } catch {
      toast.error("Failed to save breathing exercise.", { id: toastId });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={cn("flex flex-col gap-5 rounded-3xl border border-border/60 bg-card p-6 shadow-sm", className)}>
      <div className="flex items-center justify-between border-b border-border/40 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/10 text-sky-500">
            <Wind className="h-5 w-5" />
          </div>
          <div>
            <h4 className="text-base font-semibold">Animated Breathing Pacer</h4>
            <p className="text-xs text-muted-foreground">Somatic vagal nerve stimulation & nervous system regulation</p>
          </div>
        </div>
        <Button variant="ghost" size="sm" onClick={handleReset} className="gap-1">
          <RotateCcw className="h-3.5 w-3.5" /> Reset
        </Button>
      </div>

      {instructions && (
        <p className="rounded-2xl bg-muted/40 p-3 text-xs text-muted-foreground">
          💡 <span className="font-medium text-foreground">Guidance:</span> {instructions}
        </p>
      )}

      {/* Preset selection */}
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            disabled={readOnly || isActive}
            onClick={() => {
              setSelectedPreset(p);
              handleReset();
            }}
            className={cn(
              "rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors",
              selectedPreset.id === p.id
                ? "border-sky-500 bg-sky-500/10 text-sky-600 dark:text-sky-400"
                : "border-border/60 bg-background/50 hover:border-border"
            )}
          >
            {p.name}
          </button>
        ))}
      </div>

      {/* Breathing circle visualization */}
      <div className="flex flex-col items-center justify-center py-6">
        <div className="relative flex h-48 w-48 items-center justify-center">
          <div
            className={cn(
              "absolute inset-0 rounded-full border-4 border-sky-400/30 transition-transform duration-1000 ease-in-out",
              phase === "Inhale" && "scale-100 bg-sky-400/20 duration-[4000ms]",
              phase === "Hold" && "scale-100 bg-sky-400/30",
              phase === "Exhale" && "scale-50 bg-sky-400/10 duration-[4000ms]",
              phase === "Pause" && "scale-50 bg-sky-400/5"
            )}
          />
          <div className="z-10 flex flex-col items-center gap-1 text-center">
            <span className="text-xl font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
              {isActive ? phase : "Ready"}
            </span>
            {isActive && (
              <span className="text-2xl font-extrabold tracking-tight">
                <NumberFlow value={secondsInPhase + 1} />s
              </span>
            )}
            <span className="text-xs text-muted-foreground">
              Cycles: <NumberFlow value={cyclesCompleted} />
            </span>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-3">
          <Button
            type="button"
            disabled={readOnly}
            onClick={handleToggle}
            className="gap-2"
          >
            {isActive ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {isActive ? "Pause Pacer" : "Start Breathing"}
          </Button>
        </div>
      </div>

      {/* Pre/post assessment */}
      <div className="flex flex-col gap-4 border-t border-border/40 pt-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5 rounded-2xl bg-muted/20 p-3">
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">Pre-SUDs</span>
              <span className="font-bold"><NumberFlow value={preDistress} /> / 10</span>
            </div>
            <input
              type="range"
              min={1}
              max={10}
              disabled={readOnly}
              value={preDistress}
              onChange={(e) => setPreDistress(Number(e.target.value))}
              className="w-full accent-sky-500"
            />
          </div>

          <div className="flex flex-col gap-1.5 rounded-2xl bg-muted/20 p-3">
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">Post-SUDs</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400"><NumberFlow value={postDistress} /> / 10</span>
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
        </div>

        <div className="flex items-center justify-between rounded-2xl bg-accent/20 p-3.5">
          <span className="text-xs font-medium">Distress Delta:</span>
          <span className="text-lg font-bold text-emerald-600 dark:text-emerald-400">
            -<NumberFlow value={distressDrop} /> pts
          </span>
        </div>

        <Button
          type="button"
          size="sm"
          disabled={readOnly || isSubmitting || isSubmitted || cyclesCompleted === 0}
          onClick={handleSubmit}
          className="gap-1.5"
        >
          {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {isSubmitted ? "Completed" : "Complete Breathing Session"}
        </Button>
      </div>
    </div>
  );
}
