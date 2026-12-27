import NumberFlow from "@number-flow/react";
import { TrendBadge, type StatTrend } from "@repo/ui/components/trend-badge";
import { DashboardCardLink, DashboardCardCta } from "./dashboard-card-link";

function UsageStat({
	label,
	value,
	trend,
}: {
	label: string;
	value: number;
	trend: StatTrend;
}) {
	return (
		<div className="flex flex-col gap-1">
			<span className="text-2xl font-semibold tabular-nums">
				<NumberFlow value={value} />
			</span>
			<span className="text-xs text-muted-foreground">{label}</span>
			<TrendBadge trend={trend} className="text-xs" />
		</div>
	);
}

/** No single number sums up "usage" — check-ins, sessions, and messages are
 * three different engagement shapes, so this card shows them side by side
 * rather than picking one to headline. */
export function UsageCard({
	checkins,
	checkinsTrend,
	sessions,
	sessionsTrend,
	chatMessages,
	chatMessagesTrend,
}: {
	checkins: number;
	checkinsTrend: StatTrend;
	sessions: number;
	sessionsTrend: StatTrend;
	chatMessages: number;
	chatMessagesTrend: StatTrend;
}) {
	return (
		<DashboardCardLink href="/admin/usage">
			<span className="text-sm text-muted-foreground">Usage</span>
			<div className="grid grid-cols-3 gap-4">
				<UsageStat label="Check-ins" value={checkins} trend={checkinsTrend} />
				<UsageStat label="Sessions" value={sessions} trend={sessionsTrend} />
				<UsageStat label="Messages sent" value={chatMessages} trend={chatMessagesTrend} />
			</div>
			<DashboardCardCta>View usage</DashboardCardCta>
		</DashboardCardLink>
	);
}
