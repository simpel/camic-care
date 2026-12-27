import NumberFlow from "@number-flow/react";
import { DashboardCardLink, DashboardCardCta } from "./dashboard-card-link";

function WaitlistStat({ label, value }: { label: string; value: number }) {
	return (
		<div className="flex flex-col gap-1">
			<span className="text-2xl font-semibold tabular-nums">
				<NumberFlow value={value} />
			</span>
			<span className="text-xs text-muted-foreground">{label}</span>
		</div>
	);
}

/** Not-invited and invited only make sense together — either alone hides
 * whether the waitlist is actually a backlog or already worked through. */
export function WaitlistCard({
	notInvited,
	invited,
}: {
	notInvited: number;
	invited: number;
}) {
	return (
		<DashboardCardLink href="/admin/waitinglist">
			<span className="text-sm text-muted-foreground">Waiting list</span>
			<div className="grid grid-cols-2 gap-4">
				<WaitlistStat label="Not invited" value={notInvited} />
				<WaitlistStat label="Invited" value={invited} />
			</div>
			<DashboardCardCta>View waiting list</DashboardCardCta>
		</DashboardCardLink>
	);
}
