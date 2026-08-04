"use client";

import { ChatCard, readToolOutput, shortDate, type ChatCardProps } from "@repo/ui/chat-cards";
import { UpgradeButton } from "@/src/components/upgrade-button";

export type UpgradeRequiredOutput = {
	/** ISO string — when the current billing period (and its credits) resets,
	 * if known. `assertLlmAllowed`'s `UsageLimitError.periodEnd` can be null
	 * (e.g. an unattributed subscription), in which case the card just skips
	 * the reset-date line rather than guessing. */
	periodEnd: string | null;
	/** Where Stripe Checkout should return the user once it completes — the
	 * page this card was rendered on, so they land back in the same thread. */
	returnPath: string;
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
	const returnPath = output?.returnPath || "/";

	return (
		<ChatCard>
			<ChatCard.Header title="Out of AI credits" />
			<ChatCard.Body>
				<p className="text-balance">
					This account is out of AI credits for the current billing period, so chat
					can&rsquo;t reply right now.
					{output?.periodEnd
						? ` More credits arrive when it resets on ${shortDate(output.periodEnd)}, or upgrade for more now.`
						: " Upgrade for more credits, or wait for the next period to reset."}
				</p>
			</ChatCard.Body>
			<div className="flex justify-end">
				<UpgradeButton returnPath={returnPath} variant="outline" size="sm" />
			</div>
		</ChatCard>
	);
}
