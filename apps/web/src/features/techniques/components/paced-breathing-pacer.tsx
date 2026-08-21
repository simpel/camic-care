"use client";

import { useState, useEffect } from "react";
import NumberFlow from "@number-flow/react";
import { Play, Pause, RotateCcw } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { Card } from "@repo/ui/shadcn/components/ui/card";

interface PacedBreathingPacerProps {
	/** Seconds for inhale (default: 4) */
	inhaleSeconds?: number;
	/** Seconds for hold (default: 4) */
	holdSeconds?: number;
	/** Seconds for exhale (default: 6) */
	exhaleSeconds?: number;
	className?: string;
}

type Phase = "inhale" | "hold" | "exhale";

export function PacedBreathingPacer({
	inhaleSeconds = 4,
	holdSeconds = 4,
	exhaleSeconds = 6,
	className,
}: PacedBreathingPacerProps) {
	const [isActive, setIsActive] = useState(false);
	const [phase, setPhase] = useState<Phase>("inhale");
	const [secondsRemaining, setSecondsRemaining] = useState(inhaleSeconds);

	useEffect(() => {
		if (!isActive) return;

		const timer = setInterval(() => {
			setSecondsRemaining((prev) => {
				if (prev > 1) {
					return prev - 1;
				}

				// Phase transition
				if (phase === "inhale") {
					if (holdSeconds > 0) {
						setPhase("hold");
						return holdSeconds;
					}
					setPhase("exhale");
					return exhaleSeconds;
				}

				if (phase === "hold") {
					setPhase("exhale");
					return exhaleSeconds;
				}

				// phase === 'exhale'
				setPhase("inhale");
				return inhaleSeconds;
			});
		}, 1000);

		return () => clearInterval(timer);
	}, [isActive, phase, inhaleSeconds, holdSeconds, exhaleSeconds]);

	const handleReset = () => {
		setIsActive(false);
		setPhase("inhale");
		setSecondsRemaining(inhaleSeconds);
	};

	const phaseLabel =
		phase === "inhale" ? "Breathe In" : phase === "hold" ? "Hold" : "Breathe Out";

	const getCircleScale = () => {
		if (!isActive) return "scale-100";
		if (phase === "inhale") return "scale-125 bg-primary/20 border-primary/60";
		if (phase === "hold") return "scale-125 bg-primary/30 border-primary/80";
		return "scale-90 bg-muted/40 border-muted-foreground/40";
	};

	return (
		<Card
			className={cn(
				"not-prose my-8 items-center gap-6 p-8",
				className,
			)}
		>
			<div className="flex flex-col items-center gap-1 text-center">
				<span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
					Interactive Breathing Guide
				</span>
				<h4 className="text-xl font-medium tracking-tight">Paced Breathing Practice</h4>
			</div>

			<div className="relative flex h-52 w-52 items-center justify-center">
				{/* Outer pulse ring */}
				<div
					className={cn(
						"absolute inset-0 rounded-full border-2 border-primary/20 transition-all duration-1000 ease-in-out",
						getCircleScale(),
					)}
				/>

				{/* Inner content */}
				<div className="relative z-10 flex flex-col items-center gap-1">
					<span className="text-sm font-medium text-muted-foreground transition-colors duration-500">
						{isActive ? phaseLabel : "Ready"}
					</span>
					<div className="text-4xl font-semibold tracking-tight text-foreground">
						<NumberFlow value={secondsRemaining} />
					</div>
					<span className="text-xs text-muted-foreground">seconds</span>
				</div>
			</div>

			<div className="flex items-center gap-3">
				<Button
					onClick={() => setIsActive(!isActive)}
					variant={isActive ? "outline" : "default"}
					className="gap-2 rounded-full px-6"
				>
					{isActive ? (
						<>
							<Pause className="h-4 w-4" /> Pause
						</>
					) : (
						<>
							<Play className="h-4 w-4" /> Start Pacing
						</>
					)}
				</Button>
				{isActive && (
					<Button onClick={handleReset} variant="ghost" size="icon">
						<RotateCcw className="h-4 w-4 text-muted-foreground" />
					</Button>
				)}
			</div>
		</Card>
	);
}
