"use client";

import { Activity, ShieldCheck } from "lucide-react";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { Card } from "@repo/ui/shadcn/components/ui/card";

interface NervousSystemMeterProps {
	sympatheticPercent?: number; // 0 to 100
	parasympatheticPercent?: number; // 0 to 100
	sympatheticLabel?: string;
	parasympatheticLabel?: string;
	className?: string;
}

export function NervousSystemMeter({
	sympatheticPercent = 30,
	parasympatheticPercent = 70,
	sympatheticLabel = "Fight / Flight (Arousal)",
	parasympatheticLabel = "Rest & Digest (Safety)",
	className,
}: NervousSystemMeterProps) {
	return (
		<Card
			className={cn(
				"not-prose my-8 gap-6 p-6 md:p-8",
				className,
			)}
		>
			<div className="flex flex-col gap-1">
				<span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
					Autonomic Nervous System Response
				</span>
				<h4 className="text-xl font-medium tracking-tight">Physiological Shift</h4>
			</div>

			<div className="flex flex-col gap-4">
				<div className="flex items-center justify-between text-xs font-semibold">
					<span className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
						<Activity className="h-4 w-4" /> {sympatheticLabel} ({sympatheticPercent}%)
					</span>
					<span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
						<ShieldCheck className="h-4 w-4" /> {parasympatheticLabel} ({parasympatheticPercent}%)
					</span>
				</div>

				<div className="relative h-4 w-full overflow-hidden rounded-full bg-muted">
					<div
						className="absolute left-0 top-0 h-full bg-gradient-to-r from-amber-500 to-amber-600 transition-all duration-700"
						style={{ width: `${sympatheticPercent}%` }}
					/>
					<div
						className="absolute right-0 top-0 h-full bg-gradient-to-r from-emerald-500 to-emerald-600 transition-all duration-700"
						style={{ width: `${parasympatheticPercent}%` }}
					/>
				</div>
			</div>

			<p className="text-xs text-muted-foreground leading-relaxed">
				Techniques like paced breathing and sensory grounding directly activate the vagus nerve, sending safety signals to the brain stem to turn down autonomic fight-or-flight arousal.
			</p>
		</Card>
	);
}
