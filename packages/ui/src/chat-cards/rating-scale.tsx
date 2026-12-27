"use client";

import { Button } from "@repo/ui/shadcn/components/ui/button";

/** A row of numbers to tap, with its two ends named. The ends matter: mood runs
 * from low to good, distress from none to the worst it gets. */
export function RatingScale({
	min,
	max,
	lowLabel,
	highLabel,
	selected = null,
	disabled = false,
	onSelect,
	onDecline,
}: {
	min: number;
	max: number;
	lowLabel: string;
	highLabel: string;
	selected?: number | null;
	disabled?: boolean;
	onSelect: (value: number) => void;
	/** Not wanting to say is an answer, so it gets a button instead of silence. */
	onDecline?: () => void;
}) {
	const values = Array.from({ length: max - min + 1 }, (_, i) => min + i);
	return (
		<div data-component="RatingScale" className="flex flex-col gap-1.5">
			<div className="grid auto-cols-fr grid-flow-col gap-1 sm:gap-1.5" role="group">
				{values.map((value) => (
					<Button
						key={value}
						type="button"
						variant={value === selected ? "default" : "outline"}
						size="sm"
						className="min-w-0 px-0 tabular-nums"
						aria-pressed={value === selected}
						disabled={disabled}
						onClick={() => onSelect(value)}
					>
						{value}
					</Button>
				))}
			</div>
			<div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
				<span>
					{min} = {lowLabel} · {max} = {highLabel}
				</span>
				{onDecline && (
					<Button
						type="button"
						variant="link"
						size="sm"
						className="h-auto p-0 text-xs text-muted-foreground"
						disabled={disabled}
						onClick={onDecline}
					>
						Rather not say
					</Button>
				)}
			</div>
		</div>
	);
}
