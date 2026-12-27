"use client";

import { ChatCard, daysUntil, shortDate } from "@repo/ui/chat-cards";
import { UpgradeButton } from "@/src/components/upgrade-button";
import { BuyCreditsButton } from "@/src/components/buy-credits-button";

export type UpgradeRequiredOutput = {
	/** ISO string — when the current billing period (and its credits) resets,
	 * if known. `assertLlmAllowed`'s `UsageLimitError.periodEnd` can be null
	 * (e.g. an unattributed subscription), in which case the card just skips
	 * the reset-date line rather than guessing. */
	periodEnd: string | null;
	/** Where Stripe Checkout should return the user once it completes — the
	 * page this card was rendered on, so they land back in the same thread. */
	returnPath: string;
	/** The current plan's monthly credit allotment, if the profile has a
	 * subscription — tier *names* aren't distinguishing (every `PriceTier` is
	 * named "Credits Subscription", see upgrade-card.tsx), so this is how the
	 * card identifies "your current plan" rather than by name. */
	currentPlanCredits: number | null;
	/** Set in the browser, never stored, on the way back from checkout
	 * (`useConversation`). */
	resolved?: boolean;
};

/**
 * Out of credits, as the last thing in the conversation. The server stores it
 * when a turn is refused and the browser draws the same one at once.
 */
export function UpgradeRequiredCard({ data: output }: { data: UpgradeRequiredOutput }) {
	if (output.resolved) {
		return (
			<ChatCard component="UpgradeRequiredCard">
				<ChatCard.Header title="Upgrade successful" />
				<ChatCard.Body>
					<p className="text-balance">You&apos;re all set. Continuing your conversation.</p>
				</ChatCard.Body>
			</ChatCard>
		);
	}

	const returnPath = output.returnPath || "/";
	const resetDays = output.periodEnd ? daysUntil(output.periodEnd) : null;
	const heading =
		resetDays != null
			? `Out of credits - resets in ${resetDays} ${resetDays === 1 ? "day" : "days"}`
			: "Out of credits";

	return (
		<ChatCard component="UpgradeRequiredCard">
			<ChatCard.Header title={heading} />
			<ChatCard.Body>
				<p className="text-balance">
					This account is out of credits for the current billing period, so chat
					can&apos;t reply right now.
					{output.periodEnd
						? ` More credits arrive when it resets on ${shortDate(output.periodEnd)}, or upgrade for more now.`
						: " Upgrade for more credits, or wait for the next period to reset."}
				</p>
				{output.currentPlanCredits != null && (
					<p className="text-sm text-muted-foreground">
						Current plan: {output.currentPlanCredits} credits/month.
					</p>
				)}
			</ChatCard.Body>
			<div className="flex justify-end gap-2 px-(--card-spacing) pt-1">
				<BuyCreditsButton returnPath={returnPath} variant="ghost" size="sm" />
				<UpgradeButton returnPath={returnPath} variant="outline" size="sm" />
			</div>
		</ChatCard>
	);
}
