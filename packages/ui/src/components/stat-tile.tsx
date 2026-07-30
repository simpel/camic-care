import { Minus, TrendingDown, TrendingUp } from "lucide-react";
import { cn } from "@repo/ui/shadcn/lib/utils";

export type StatTrend = {
	direction: "up" | "down" | "flat";
	deltaPct: number | null;
};

function TrendBadge({ trend }: { trend: StatTrend }) {
	const Icon = trend.direction === "up" ? TrendingUp : trend.direction === "down" ? TrendingDown : Minus;
	const label =
		trend.deltaPct === null
			? trend.direction === "up"
				? "New"
				: "—"
			: `${trend.deltaPct > 0 ? "+" : ""}${Math.round(trend.deltaPct)}%`;

	return (
		<span
			className={cn(
				"inline-flex items-center gap-1 text-sm font-medium tabular-nums",
				trend.direction === "up" && "text-success",
				trend.direction === "down" && "text-destructive",
				trend.direction === "flat" && "text-muted-foreground"
			)}
		>
			<Icon className="size-3.5" />
			{label}
		</span>
	);
}

export function StatTile({
	label,
	value,
	trend,
	className,
}: {
	label: string;
	value: string | number;
	trend?: StatTrend;
	className?: string;
}) {
	return (
		<div className={cn("flex flex-col gap-1", className)}>
			<div className="flex items-baseline gap-2">
				<span className="text-3xl font-semibold tabular-nums">{value}</span>
				{trend && <TrendBadge trend={trend} />}
			</div>
			<span className="text-sm text-muted-foreground">{label}</span>
		</div>
	);
}
