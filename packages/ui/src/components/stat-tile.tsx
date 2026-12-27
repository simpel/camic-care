import NumberFlow, { type Format } from "@number-flow/react";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { TrendBadge, type StatTrend } from "@repo/ui/components/trend-badge";

export type { StatTrend };

export function StatTile({
	label,
	value,
	format,
	trend,
	size = "default",
	className,
}: {
	label: string;
	value: string | number;
	/** Intl.NumberFormat options — only used when `value` is a number, so
	 * NumberFlow can animate + format it in one pass. */
	format?: Format;
	trend?: StatTrend;
	size?: "default" | "sm" | "mini";
	className?: string;
}) {
	const valueSizeClass =
		size === "mini"
			? "text-base font-semibold"
			: size === "sm"
				? "text-xl font-semibold"
				: "text-3xl font-semibold";

	const labelSizeClass =
		size === "mini"
			? "text-[10px] text-muted-foreground tracking-wider"
			: size === "sm"
				? "text-xs text-muted-foreground"
				: "text-sm text-muted-foreground";

	return (
		<div className={cn("flex flex-col gap-0.5", className)}>
			<div className="flex items-baseline gap-1.5">
				<span
					className={cn(
						"tabular-nums text-foreground",
						valueSizeClass,
						typeof value === "number" && value < 0 && "text-red-600 dark:text-red-500",
					)}
				>
					{typeof value === "number" ? <NumberFlow value={value} format={format} /> : value}
				</span>
				{trend && <TrendBadge trend={trend} />}
			</div>
			<span className={labelSizeClass}>{label}</span>
		</div>
	);
}

export function MiniStatTile(props: Omit<React.ComponentProps<typeof StatTile>, "size">) {
	return <StatTile {...props} size="mini" />;
}
