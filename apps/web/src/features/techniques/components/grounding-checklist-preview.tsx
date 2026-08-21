"use client";

import { useState } from "react";
import { Check, Eye, Hand, Volume2, Wind, Sparkles, RotateCcw } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { Card } from "@repo/ui/shadcn/components/ui/card";

const STEPS = [
	{
		count: 5,
		sense: "See",
		icon: Eye,
		description: "Notice 5 distinct objects around you right now.",
		prompt: "Look for colors, textures, or shapes in the room.",
	},
	{
		count: 4,
		sense: "Feel",
		icon: Hand,
		description: "Notice 4 physical sensations.",
		prompt: "Feet pressed on the floor, fabric on skin, warmth of your hands.",
	},
	{
		count: 3,
		sense: "Hear",
		icon: Volume2,
		description: "Notice 3 ambient sounds.",
		prompt: "Clock ticking, hum of an appliance, distant traffic.",
	},
	{
		count: 2,
		sense: "Smell",
		icon: Wind,
		description: "Notice 2 scents (or 2 favorite smells).",
		prompt: "Fresh air, coffee, paper, or imagine a soothing scent.",
	},
	{
		count: 1,
		sense: "Taste",
		icon: Sparkles,
		description: "Notice 1 taste (or 1 thing you are grateful for).",
		prompt: "Linger on the current taste in your mouth or a positive thought.",
	},
];

export function GroundingChecklistPreview({ className }: { className?: string }) {
	const [activeStep, setActiveStep] = useState<number>(0);
	const [completed, setCompleted] = useState<boolean[]>(new Array(STEPS.length).fill(false));

	const handleStepClick = (index: number) => {
		const nextCompleted = [...completed];
		nextCompleted[index] = !nextCompleted[index];
		setCompleted(nextCompleted);

		if (index === activeStep && index < STEPS.length - 1) {
			setActiveStep(index + 1);
		}
	};

	const handleReset = () => {
		setActiveStep(0);
		setCompleted(new Array(STEPS.length).fill(false));
	};

	const allDone = completed.every(Boolean);

	return (
		<Card
			className={cn(
				"not-prose my-8 gap-6 p-6 md:p-8",
				className,
			)}
		>
			<div className="flex flex-col gap-1">
				<span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
					Sensory Re-anchoring
				</span>
				<h4 className="text-xl font-medium tracking-tight">5-4-3-2-1 Interactive Step Check</h4>
			</div>

			<div className="flex flex-col gap-3">
				{STEPS.map((step, index) => {
					const Icon = step.icon;
					const isDone = completed[index];
					const isCurrent = index === activeStep && !allDone;

					return (
						<button
							key={step.sense}
							type="button"
							onClick={() => handleStepClick(index)}
							className={cn(
								"group flex w-full items-center justify-between gap-4 rounded-2xl border p-4 text-left transition-all duration-300",
								isDone
									? "border-primary/40 bg-primary/5 text-foreground"
									: isCurrent
										? "border-primary/80 bg-card shadow-sm ring-1 ring-primary/40"
										: "border-border/40 bg-background/50 hover:border-border/80",
							)}
						>
							<div className="flex items-center gap-3.5">
								<div
									className={cn(
										"flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors",
										isDone
											? "bg-primary text-primary-foreground"
											: "bg-muted text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary",
									)}
								>
									{isDone ? <Check className="h-5 w-5" /> : <Icon className="h-5 w-5" />}
								</div>
								<div className="flex flex-col">
									<span className="text-sm font-semibold">
										{step.count} Things You {step.sense}
									</span>
									<span className="text-xs text-muted-foreground">{step.prompt}</span>
								</div>
							</div>
							<span className="text-xs font-medium text-muted-foreground">
								{isDone ? "Completed" : `Step ${index + 1}`}
							</span>
						</button>
					);
				})}
			</div>

			{allDone ? (
				<div className="flex items-center justify-between rounded-2xl bg-accent/30 p-4">
					<span className="text-sm font-medium text-accent-foreground">
						All 5 sensory steps completed. Notice how your body feels right now.
					</span>
					<Button onClick={handleReset} variant="ghost" size="sm" className="gap-1.5">
						<RotateCcw className="h-4 w-4" /> Reset
					</Button>
				</div>
			) : (
				<p className="text-xs text-muted-foreground text-center">
					Tap each step as you notice your surroundings to re-anchor in the present moment.
				</p>
			)}
		</Card>
	);
}
