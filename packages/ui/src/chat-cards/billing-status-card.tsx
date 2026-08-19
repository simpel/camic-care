"use client";

import { StatTile } from "@repo/ui/components/stat-tile";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import Link from "next/link";
import {
	ChatCard,
	ChatCardPending,
	readToolOutput,
	toolNameFromPart,
	type ChatCardProps,
} from "./chat-card";

export type BillingStatusOutput = {
	tierName?: string;
	hasSubscription?: boolean;
	creditsBalance?: number;
	tierCredits?: number;
	periodEnd?: string | null;
	cancelAtPeriodEnd?: boolean;
	status?: string;
	url?: string;
};

/**
 * Renders `billing_status` tool output stacked vertically:
 * 1. StatTile (Credits remaining & plan)
 * 2. Progress bar
 * 3. Action button at the bottom.
 */
export function BillingStatusCard({ part, mode = "panel" }: ChatCardProps) {
	const { pending, failed, output } = readToolOutput<BillingStatusOutput>(part);
	const tool = toolNameFromPart(part);
	const component = "BillingStatusCard";

	if (failed) return null;
	if (pending) return <ChatCardPending label="Checking billing status…" tool={tool} component={component} />;

	const tierName = output?.tierName ?? "Free";
	const hasSubscription = output?.hasSubscription ?? false;
	const creditsBalance = output?.creditsBalance ?? 0;
	const tierCredits = output?.tierCredits ?? 0;
	const status = output?.status ?? "active";
	const billingUrl = output?.url ?? "/account/billing";

	const isPastDue = status === "past_due";
	const percent =
		tierCredits > 0 ? Math.min(100, Math.max(0, Math.round((creditsBalance / tierCredits) * 100))) : 0;

	// Visual indicator colors
	const barColor = isPastDue || percent === 0
		? "bg-destructive"
		: percent <= 30
			? "bg-amber-500"
			: "bg-emerald-500";

	const content = (
		<ChatCard.Body tool={tool} component={component}>
			<div className="flex flex-col gap-3">
				{/* 1. StatTile */}
				<StatTile
					label={tierCredits > 0 ? `${creditsBalance} of ${tierCredits} credits remaining (${tierName})` : `credits remaining (${tierName})`}
					value={creditsBalance}
				/>

				{/* 2. Progress Bar */}
				{tierCredits > 0 && (
					<div className="h-2 w-full overflow-hidden rounded-full bg-muted/60">
						<div
							className={`h-full transition-all duration-500 rounded-full ${barColor}`}
							style={{ width: `${percent}%` }}
						/>
					</div>
				)}

				{/* 3. Action Button at Bottom Vertically */}
				{mode === "panel" && (
					<div className="pt-1">
						<Button
							variant="outline"
							size="sm"
							className="w-full sm:w-auto text-xs"
							render={<Link href={billingUrl} />}
							nativeButton={false}
						>
							{hasSubscription ? "Manage subscription" : "Upgrade plan"}
						</Button>
					</div>
				)}
			</div>
		</ChatCard.Body>
	);

	if (mode === "content") return content;
	return <ChatCard tool={tool} component={component}>{content}</ChatCard>;
}
