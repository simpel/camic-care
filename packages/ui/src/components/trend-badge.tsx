import { Minus, TrendingDown, TrendingUp } from "lucide-react";
import NumberFlow from "@number-flow/react";
import { cn } from "@repo/ui/shadcn/lib/utils";

export type StatTrend = {
	direction: "up" | "down" | "flat";
	deltaPct: number | null;
};

export function TrendBadge({ trend, className }: { trend: StatTrend; className?: string }) {
	const Icon = trend.direction === "up" ? TrendingUp : trend.direction === "down" ? TrendingDown : Minus;

	return (
		<span
			className={cn(
				"inline-flex items-center gap-1 text-sm font-medium tabular-nums",
				trend.direction === "up" && "text-success",
				trend.direction === "down" && "text-destructive",
				trend.direction === "flat" && "text-muted-foreground",
				className
			)}
		>
			<Icon className="size-3.5" />
			{trend.deltaPct === null ? (
				trend.direction === "up" ? "New" : "—"
			) : (
				<NumberFlow
					value={trend.deltaPct}
					format={{ signDisplay: "exceptZero", maximumFractionDigits: 0 }}
					suffix="%"
				/>
			)}
		</span>
	);
}
