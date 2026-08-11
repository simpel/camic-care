"use client";

import { useState } from "react";
import { ArrowLeftRight, Sparkles } from "lucide-react";
import { cn } from "@repo/ui/shadcn/lib/utils";

interface ThoughtPair {
	automaticThought: string;
	cognitiveDistortion?: string;
	reframedThought: string;
}

interface ThoughtReframingSliderProps {
	title?: string;
	pairs?: ThoughtPair[];
	className?: string;
}

const DEFAULT_PAIRS: ThoughtPair[] = [
	{
		automaticThought: "I'm having a panic attack, something is seriously wrong with me.",
		cognitiveDistortion: "Catastrophizing & Alarm Misinterpretation",
		reframedThought:
			"This is an intense rush of adrenaline. It is uncomfortable, but it is harmless and will peak and pass in a few minutes.",
	},
	{
		automaticThought: "I can't stop thinking about this, I'm going to ruin my whole week.",
		cognitiveDistortion: "Overgeneralization",
		reframedThought:
			"My mind is caught in a loop right now. I don't have to solve this thought immediately; I can notice it and step back.",
	},
];

export function ThoughtReframingSlider({
	title = "Cognitive Reframing Example",
	pairs = DEFAULT_PAIRS,
	className,
}: ThoughtReframingSliderProps) {
	const [activeTab, setActiveTab] = useState<"automatic" | "reframed">("automatic");
	const [selectedIndex, setSelectedIndex] = useState(0);

	const currentPair = pairs[selectedIndex] ?? DEFAULT_PAIRS[0] ?? {
		automaticThought: "I am having a difficult moment right now.",
		cognitiveDistortion: "Catastrophizing",
		reframedThought: "I can step back and breathe.",
	};

	return (
		<div
			className={cn(
				"my-8 flex flex-col gap-6 rounded-3xl border border-border/60 bg-card p-6 shadow-sm md:p-8",
				className,
			)}
		>
			<div className="flex items-center justify-between gap-4">
				<div className="flex flex-col gap-1">
					<span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
						Interactive Shift
					</span>
					<h4 className="text-xl font-medium tracking-tight">{title}</h4>
				</div>

				<div className="flex items-center gap-1.5 rounded-full border border-border/80 bg-background p-1">
					<button
						type="button"
						onClick={() => setActiveTab("automatic")}
						className={cn(
							"rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
							activeTab === "automatic"
								? "bg-destructive/10 text-destructive font-semibold"
								: "text-muted-foreground hover:text-foreground",
						)}
					>
						Automatic Thought
					</button>
					<button
						type="button"
						onClick={() => setActiveTab("reframed")}
						className={cn(
							"rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
							activeTab === "reframed"
								? "bg-primary/15 text-primary font-semibold"
								: "text-muted-foreground hover:text-foreground",
						)}
					>
						Balanced Reframe
					</button>
				</div>
			</div>

			<div
				className={cn(
					"relative flex min-h-36 flex-col justify-center rounded-2xl border p-6 transition-all duration-500",
					activeTab === "automatic"
						? "border-destructive/30 bg-destructive/5"
						: "border-primary/40 bg-primary/5",
				)}
			>
				<div className="mb-2 flex items-center justify-between text-xs font-medium">
					<span
						className={cn(
							activeTab === "automatic" ? "text-destructive font-semibold" : "text-primary font-semibold",
						)}
					>
						{activeTab === "automatic" ? "Unhelpful Cognitive Loop" : "Balanced & Grounded Perspective"}
					</span>
					{activeTab === "automatic" && currentPair.cognitiveDistortion && (
						<span className="rounded-full bg-destructive/10 px-2.5 py-0.5 text-[11px] text-destructive">
							{currentPair.cognitiveDistortion}
						</span>
					)}
					{activeTab === "reframed" && (
						<span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] text-primary">
							<Sparkles className="h-3 w-3" /> Cognitive Restructuring
						</span>
					)}
				</div>

				<p className="text-base font-medium leading-relaxed">
					&ldquo;{activeTab === "automatic" ? currentPair.automaticThought : currentPair.reframedThought}&rdquo;
				</p>
			</div>

			{pairs.length > 1 && (
				<div className="flex items-center justify-between text-xs text-muted-foreground">
					<span>
						Example {selectedIndex + 1} of {pairs.length}
					</span>
					<div className="flex items-center gap-2">
						{pairs.map((_, idx) => (
							<button
								key={idx}
								type="button"
								onClick={() => setSelectedIndex(idx)}
								className={cn(
									"h-2 w-2 rounded-full transition-all",
									idx === selectedIndex ? "w-6 bg-primary" : "bg-muted-foreground/30 hover:bg-muted-foreground/60",
								)}
							/>
						))}
					</div>
				</div>
			)}
		</div>
	);
}
