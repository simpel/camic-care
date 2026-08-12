"use client";

import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@repo/ui/shadcn/components/ui/select";

export type TimeRangeOption = "7d" | "14d" | "30d" | "90d" | "1y";

const TIME_RANGE_LABELS: Record<TimeRangeOption, string> = {
	"7d": "Last 7 days",
	"14d": "Last 14 days",
	"30d": "Last 30 days",
	"90d": "Last 90 days",
	"1y": "Last 1 year",
};

export function TimeRangeSelect({
	value = "90d",
	onChange,
}: {
	value?: TimeRangeOption | string;
	onChange?: (value: TimeRangeOption) => void;
}) {
	const currentVal = (value in TIME_RANGE_LABELS ? value : "90d") as TimeRangeOption;

	return (
		<Select value={currentVal} onValueChange={(val) => onChange?.(val as TimeRangeOption)}>
			<SelectTrigger size="sm" className="h-8 px-2.5 text-xs font-medium border-border/40 bg-muted/30">
				<SelectValue placeholder="Select range">
					{TIME_RANGE_LABELS[currentVal]}
				</SelectValue>
			</SelectTrigger>
			<SelectContent align="end" className="min-w-32">
				{Object.entries(TIME_RANGE_LABELS).map(([key, label]) => (
					<SelectItem key={key} value={key} className="text-xs">
						{label}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}
