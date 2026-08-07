"use client";

import NumberFlow from "@number-flow/react";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { AlertTriangle, CreditCard } from "lucide-react";
import Link from "next/link";
import {
	ChatCard,
	ChatCardPending,
	readToolOutput,
	shortDate,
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
 * Renders `billing_status` tool output (#134).
 * Shows tier name badge, remaining credit balance with NumberFlow,
 * renewal/cancellation date, past_due warning, and CTA to manage billing.
 */
export function BillingStatusCard({ part, mode = "panel" }: ChatCardProps) {
	const { pending, failed, output } = readToolOutput<BillingStatusOutput>(part);

	if (failed) return null;
	if (pending) return <ChatCardPending label="Checking billing status…" />;

	const tierName = output?.tierName ?? "Free";
	const hasSubscription = output?.hasSubscription ?? false;
	const creditsBalance = output?.creditsBalance ?? 0;
	const tierCredits = output?.tierCredits ?? 0;
	const periodEnd = output?.periodEnd ?? null;
	const cancelAtPeriodEnd = output?.cancelAtPeriodEnd ?? false;
	const status = output?.status ?? "active";
	const billingUrl = output?.url ?? "/account/billing";

	const isPastDue = status === "past_due";
	const percent =
		tierCredits > 0 ? Math.min(100, Math.max(0, Math.round((creditsBalance / tierCredits) * 100))) : 0;

	const content = (
		<>
			<ChatCard.Header
				title={
					<span className="flex items-center gap-2">
						<CreditCard className="size-4 text-muted-foreground" />
						Billing & usage
					</span>
				}
				meta={<span className="font-medium">{tierName}</span>}
			/>

			<ChatCard.Body>
				<div className="flex flex-col gap-3 pt-1">
					{/* Stat Row */}
					<div className="flex flex-col gap-1">
						<div className="flex items-baseline gap-1 text-2xl font-semibold tabular-nums">
							<NumberFlow value={creditsBalance} />
							{tierCredits > 0 && (
								<span className="text-sm font-normal text-muted-foreground">
									/ {tierCredits} credits left
								</span>
							)}
							{tierCredits === 0 && (
								<span className="text-sm font-normal text-muted-foreground">
									credits left
								</span>
							)}
						</div>

						{/* Progress Bar for Paid Tiers */}
						{tierCredits > 0 && (
							<div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
								<div
									className="h-full bg-primary transition-all duration-500"
									style={{ width: `${percent}%` }}
								/>
							</div>
						)}
					</div>

					{/* Warning Banner for Past Due */}
					{isPastDue && (
						<div className="flex items-center gap-2 rounded-lg bg-destructive/10 p-2.5 text-xs text-destructive">
							<AlertTriangle className="size-4 shrink-0" />
							<span>Payment failed. Please update your payment method to stay active.</span>
						</div>
					)}

					{/* Subtext info */}
					<p className="text-xs text-muted-foreground">
						{periodEnd ? (
							cancelAtPeriodEnd ? (
								<>Cancels on {shortDate(periodEnd)}</>
							) : (
								<>Renews on {shortDate(periodEnd)}</>
							)
						) : (
							<>Upgrade to get more monthly credits and unlimited companion features.</>
						)}
					</p>

					{/* Footer CTA */}
					<div className="flex justify-end pt-1">
						<Button
							variant="outline"
							size="sm"
							render={<Link href={billingUrl} />}
							nativeButton={false}
						>
							{hasSubscription ? "Manage subscription" : "Upgrade plan"}
						</Button>
					</div>
				</div>
			</ChatCard.Body>
		</>
	);

	if (mode === "content") return content;
	return <ChatCard>{content}</ChatCard>;
}
