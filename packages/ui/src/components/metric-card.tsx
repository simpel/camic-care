import Link from "next/link";
import { ArrowRight } from "lucide-react";
import NumberFlow, { type Format } from "@number-flow/react";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { TrendBadge, type StatTrend } from "@repo/ui/components/trend-badge";

/** Bigger, drilldown-linked sibling of `StatTile` for a small set of headline
 * metrics — label on top, value large in the middle, a CTA into the relevant
 * management page at the bottom. Deliberately inverted from `StatTile`
 * (value-first, label-last) since this card's whole point is "here's the
 * number, now go act on it." */
export function MetricCard({
	label,
	value,
	format,
	trend,
	href,
	cta,
	className,
}: {
	label: string;
	value: string | number;
	format?: Format;
	trend?: StatTrend;
	href: string;
	cta: string;
	className?: string;
}) {
	return (
		<Link
			href={href}
			className={cn(
				"group/metric-card flex flex-col gap-4 rounded-[min(var(--radius-4xl),24px)] bg-card p-6 ring-1 ring-foreground/5 transition hover:ring-foreground/20 dark:ring-foreground/10 dark:hover:ring-foreground/20",
				className
			)}
		>
			<span className="text-sm text-muted-foreground">{label}</span>
			<div className="flex items-baseline gap-2">
				<span className="text-4xl font-semibold tabular-nums">
					{typeof value === "number" ? <NumberFlow value={value} format={format} /> : value}
				</span>
				{trend && <TrendBadge trend={trend} />}
			</div>
			<span className="mt-auto flex items-center gap-1 text-sm font-medium text-accent-foreground group-hover/metric-card:underline">
				{cta}
				<ArrowRight className="size-3.5 transition-transform group-hover/metric-card:translate-x-0.5" />
			</span>
		</Link>
	);
}
