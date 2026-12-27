import NumberFlow, { type Format } from "@number-flow/react";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { TrendBadge, type StatTrend } from "@repo/ui/components/trend-badge";
import { DashboardCardLink, DashboardCardCta } from "./dashboard-card-link";

const USD_FORMAT: Format = { style: "currency", currency: "USD" };

/** Revenue and AI cost only matter relative to each other — this leads with
 * the margin they net out to (colored by sign) and folds MRR/cost in as a
 * secondary breakdown, rather than showing three competing headline
 * numbers. */
export function ProfitCard({
	marginUsd,
	marginTrend,
	mrrUsd,
	costUsd,
}: {
	marginUsd: number;
	marginTrend: StatTrend;
	mrrUsd: number;
	costUsd: number;
}) {
	const isProfit = marginUsd >= 0;

	return (
		<DashboardCardLink href="/admin/billing">
			<span className="text-sm text-muted-foreground">Profit / loss</span>
			<div className="flex items-baseline gap-2">
				<span
					className={cn(
						"text-4xl font-semibold tabular-nums",
						isProfit ? "text-success" : "text-destructive"
					)}
				>
					<NumberFlow value={marginUsd} format={USD_FORMAT} />
				</span>
				<TrendBadge trend={marginTrend} />
			</div>
			<div className="flex items-center gap-3 text-sm text-muted-foreground">
				<span>
					MRR{" "}
					<span className="font-medium text-foreground tabular-nums">
						<NumberFlow value={mrrUsd} format={USD_FORMAT} />
					</span>
				</span>
				<span aria-hidden>·</span>
				<span>
					AI cost{" "}
					<span className="font-medium text-foreground tabular-nums">
						<NumberFlow value={costUsd} format={USD_FORMAT} />
					</span>
				</span>
			</div>
			<DashboardCardCta>View billing</DashboardCardCta>
		</DashboardCardLink>
	);
}
