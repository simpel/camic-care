"use client";

import { CheckIcon, ChevronDownIcon } from "lucide-react";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
} from "@repo/ui/shadcn/components/ui/sheet";
import { cn } from "@repo/ui/shadcn/lib/utils";

/** Above this, single segments get too thin to count, so the bar is drawn as one piece. */
const MAX_SEGMENTS = 12;

export type StepProgressProps = {
	/** Step names in order. Any number works, because only the current one is shown. */
	steps: string[];
	/** Index of the current step, counted from 0. */
	current: number;
	/** What the session is about. Heading of the list with all steps. */
	title: string;
	className?: string;
};

/**
 * Where someone is in a guided session. Shows the current step and a bar, and a
 * tap opens the whole list, so it takes the same room for 3 steps as for 30.
 */
export function StepProgress({ steps, current, title, className }: StepProgressProps) {
	const total = steps.length;
	if (total === 0) return null;

	const at = Math.min(Math.max(current, 0), total - 1);
	const segmented = total <= MAX_SEGMENTS;

	return (
		<Sheet>
			<SheetTrigger
				aria-label={`Step ${at + 1} of ${total}: ${steps[at]}. Show all steps`}
				className={cn(
					"block min-h-11 w-full rounded-lg py-1 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
					className
				)}
			>
				<span className="flex items-baseline justify-between gap-3">
					<span className="min-w-0 text-base font-medium text-foreground">{steps[at]}</span>
					<span className="inline-flex shrink-0 items-center gap-1 text-sm text-muted-foreground tabular-nums">
						{at + 1} of {total}
						<ChevronDownIcon className="size-3.5" />
					</span>
				</span>
				<span
					aria-hidden
					className={cn("mt-2 flex h-1.5", segmented && (total > 6 ? "gap-1" : "gap-1.5"))}
				>
					{segmented ? (
						steps.map((step, index) => (
							<span
								key={`${index}-${step}`}
								className={cn("flex-1 rounded-full", index <= at ? "bg-primary" : "bg-muted")}
							/>
						))
					) : (
						<span className="flex-1 overflow-hidden rounded-full bg-muted">
							<span
								className="block h-full rounded-full bg-primary"
								style={{ width: `${((at + 1) / total) * 100}%` }}
							/>
						</span>
					)}
				</span>
			</SheetTrigger>
			<SheetContent side="bottom" className="max-h-[85vh]">
				<SheetHeader className="pb-2">
					<SheetTitle>{title}</SheetTitle>
					<SheetDescription>
						Step {at + 1} of {total}
					</SheetDescription>
				</SheetHeader>
				<ol className="min-h-0 overflow-y-auto px-6 pb-6">
					{steps.map((step, index) => (
						<li
							key={`${index}-${step}`}
							aria-current={index === at ? "step" : undefined}
							className="flex min-h-12 items-center gap-3 text-base"
						>
							<span
								aria-hidden
								className={cn(
									"flex size-7 shrink-0 items-center justify-center rounded-full border text-sm font-medium tabular-nums",
									index <= at
										? "border-primary bg-primary text-primary-foreground"
										: "border-muted-foreground text-muted-foreground"
								)}
							>
								{index < at ? <CheckIcon className="size-4" /> : index + 1}
							</span>
							<span
								className={cn(
									"flex-1",
									index === at && "font-medium",
									index > at && "text-muted-foreground"
								)}
							>
								{step}
								{index < at && <span className="sr-only">, done</span>}
							</span>
							{index === at && <span className="text-sm text-muted-foreground">You’re here</span>}
						</li>
					))}
				</ol>
			</SheetContent>
		</Sheet>
	);
}
