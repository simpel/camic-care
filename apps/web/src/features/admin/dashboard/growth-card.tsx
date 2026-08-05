import NumberFlow from "@number-flow/react";
import { TrendBadge, type StatTrend } from "@repo/ui/components/trend-badge";
import { DashboardCardLink, DashboardCardCta } from "./dashboard-card-link";

/** Total users headlines the card (the state of the app), with new signups
 * this period as the supporting line (the flow that's changing it) — the
 * two numbers only make sense read together. */
export function GrowthCard({
	totalUsers,
	totalUsersTrend,
	newSignups,
	newSignupsTrend,
}: {
	totalUsers: number;
	totalUsersTrend: StatTrend;
	newSignups: number;
	newSignupsTrend: StatTrend;
}) {
	return (
		<DashboardCardLink href="/admin/users">
			<span className="text-sm text-muted-foreground">Users</span>
			<div className="flex items-baseline gap-2">
				<span className="text-4xl font-semibold tabular-nums">
					<NumberFlow value={totalUsers} />
				</span>
				<TrendBadge trend={totalUsersTrend} />
			</div>
			<div className="flex items-center gap-2 text-sm">
				<span className="font-medium tabular-nums">
					<NumberFlow value={newSignups} prefix="+" />
				</span>
				<span className="text-muted-foreground">new this period</span>
				<TrendBadge trend={newSignupsTrend} className="text-xs" />
			</div>
			<DashboardCardCta>View users</DashboardCardCta>
		</DashboardCardLink>
	);
}
