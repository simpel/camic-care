"use client";

import { ChatCard, readToolOutput, shortDate, type ChatCardProps } from "./chat-card";

export type UpgradeRequiredOutput = {
	/** ISO string — when the current billing period (and its credits) resets,
	 * if known. `assertLlmAllowed`'s `UsageLimitError.periodEnd` can be null
	 * (e.g. an unattributed subscription), in which case the card just skips
	 * the reset-date line rather than guessing. */
	periodEnd: string | null;
	/** Where "Upgrade" should return the user once checkout completes — the
	 * page this card was rendered on, so they land back in the same thread. */
	returnPath: string;
};

/**
 * The paywall's hard stop (#106): rendered as a synthetic, display-only
 * `tool-upgrade_required` part — never a real model tool call, never
 * persisted, never sent back to the server — the moment `/api/chat` answers
 * a turn with 402 `usage_limit` (see chat-client.tsx). It follows the same
 * one-tool-one-card dispatch as every real tool (`./card-registry.ts`)
 * rather than a bespoke error banner, so hitting the limit reads like any
 * other inline card instead of a dead end.
 *
 * Always "available" — there's no pending/failed state to draw, since this
 * card exists only once the 402 has already landed.
 */
export function UpgradeRequiredCard({ part }: ChatCardProps) {
	const { output } = readToolOutput<UpgradeRequiredOutput>(part);
	const returnPath = output?.returnPath || "/you";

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
			<ChatCard.Footer href={`/upgrade?returnPath=${encodeURIComponent(returnPath)}`}>
				Upgrade
			</ChatCard.Footer>
		</ChatCard>
	);
}
