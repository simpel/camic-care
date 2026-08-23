"use client";

import {
	ChatCard,
	daysUntil,
	readToolOutput,
	shortDate,
	toolNameFromPart,
	type ChatCardProps,
} from "@repo/ui/chat-cards";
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
	/** Set client-side (never persisted) once `ChatClient` sees `?upgraded=1`
	 * come back from `/checkout/return` for this thread — flips the card from
	 * the paywall stop to a one-line "you're set" notice while the thread
	 * auto-continues with the message that got blocked. */
	resolved?: boolean;
};

/**
 * The paywall's hard stop (#106): rendered as a synthetic, display-only
 * `tool-upgrade_required` part — never a real model tool call, never
 * persisted, never sent back to the server — the moment `/api/chat` answers
 * a turn with 402 `usage_limit` (see chat-client.tsx).
 *
 * App-local (not `packages/ui/src/chat-cards`, unlike every other card)
 * because its CTA is `UpgradeButton` — a dialog, not a page link — and that
 * dialog fetches `/api/billing/tiers` and posts to `/api/billing/checkout`
 * / `/api/billing/switch-tier`, all app routes `@repo/ui` has no business
 * knowing about. `message-row.tsx` swaps this in for `@repo/ui`'s registry
 * entry rather than the shared card dispatching straight to a page.
 *
 * Always "available" — there's no pending/failed state to draw, since this
 * card exists only once the 402 has already landed.
 */
export function UpgradeRequiredCard({ part }: ChatCardProps) {
	const { output } = readToolOutput<UpgradeRequiredOutput>(part);
	const tool = toolNameFromPart(part);
	const component = "UpgradeRequiredCard";

	if (output?.resolved) {
		return (
			<ChatCard tool={tool} component={component}>
				<ChatCard.Header title="Upgrade successful" />
				<ChatCard.Body>
					<p className="text-balance">You&apos;re all set. Continuing your conversation.</p>
				</ChatCard.Body>
			</ChatCard>
		);
	}

	const returnPath = output?.returnPath || "/";
	const resetDays = output?.periodEnd ? daysUntil(output.periodEnd) : null;
	const heading =
		resetDays != null
			? `Out of credits - resets in ${resetDays} ${resetDays === 1 ? "day" : "days"}`
			: "Out of credits";

	return (
		<ChatCard tool={tool} component={component}>
			<ChatCard.Header title={heading} />
			<ChatCard.Body>
				<p className="text-balance">
					This account is out of credits for the current billing period, so chat
					can&apos;t reply right now.
					{output?.periodEnd
						? ` More credits arrive when it resets on ${shortDate(output.periodEnd)}, or upgrade for more now.`
						: " Upgrade for more credits, or wait for the next period to reset."}
				</p>
				{output?.currentPlanCredits != null && (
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
