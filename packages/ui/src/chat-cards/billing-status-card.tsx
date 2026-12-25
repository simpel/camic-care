import Link from "next/link";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { StatTile } from "@repo/ui/components/stat-tile";
import { ChatCard } from "./chat-card";

export type PlanCardData = {
	tierName: string;
	hasSubscription: boolean;
	creditsBalance: number;
	tierCredits: number;
	status: string;
	url: string;
};

const LOW_CREDITS_PERCENT = 30;

/** The current plan and what is left of it. */
export function BillingStatusCard({ data }: { data: PlanCardData }) {
	const { tierName, hasSubscription, creditsBalance, tierCredits, status, url } = data;
	const percent =
		tierCredits > 0
			? Math.min(100, Math.max(0, Math.round((creditsBalance / tierCredits) * 100)))
			: 0;
	const barColor =
		status === "past_due" || percent === 0
			? "bg-destructive"
			: percent <= LOW_CREDITS_PERCENT
				? "bg-amber-500"
				: "bg-emerald-500";

	return (
		<ChatCard component="BillingStatusCard">
			<ChatCard.Body>
				<StatTile
					label={
						tierCredits > 0
							? `credits left of ${tierCredits} (${tierName})`
							: `credits left (${tierName})`
					}
					value={creditsBalance}
				/>
				{tierCredits > 0 && (
					<div className="h-2 w-full overflow-hidden rounded-full bg-muted/60">
						<div
							className={`h-full rounded-full transition-all duration-500 ${barColor}`}
							style={{ width: `${percent}%` }}
						/>
					</div>
				)}
				<div className="pt-1">
					<Button variant="outline" size="sm" render={<Link href={url} />} nativeButton={false}>
						{hasSubscription ? "Manage subscription" : "Upgrade plan"}
					</Button>
				</div>
			</ChatCard.Body>
		</ChatCard>
	);
}
