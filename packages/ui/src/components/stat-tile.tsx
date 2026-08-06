import NumberFlow, { type Format } from "@number-flow/react";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { TrendBadge, type StatTrend } from "@repo/ui/components/trend-badge";

export type { StatTrend };

export function StatTile({
	label,
	value,
	format,
	trend,
	className,
}: {
	label: string;
	value: string | number;
	/** Intl.NumberFormat options — only used when `value` is a number, so
	 * NumberFlow can animate + format it in one pass. */
	format?: Format;
	trend?: StatTrend;
	className?: string;
}) {
	return (
		<div className={cn("flex flex-col gap-1", className)}>
			<div className="flex items-baseline gap-2">
				<span
					className={cn(
						"text-3xl font-semibold tabular-nums",
						typeof value === "number" && value < 0 && "text-red-600 dark:text-red-500",
					)}
				>
					{typeof value === "number" ? <NumberFlow value={value} format={format} /> : value}
				</span>
				{trend && <TrendBadge trend={trend} />}
			</div>
			<span className="text-sm text-muted-foreground">{label}</span>
		</div>
	);
}
