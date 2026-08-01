import { Zap } from "lucide-react";
import { Heading } from "@repo/ui/components/heading";
import { UpgradeButton } from "../../components/upgrade-button";

/**
 * Shown in place of the chat UI when this account is out of AI credits for
 * the current period. Chat is available to every user now (no free/paid
 * feature split, see #113) — the only thing that can block it is running out
 * of credits, since each turn spends an LLM call.
 *
 * This is a minimal placeholder for the "out of credits" experience: the
 * fuller design for that state is not yet specified (tracked on the
 * gated-feature-removal map), so this keeps the previous paywall's shape
 * (icon, heading, copy, upgrade CTA) with out-of-credits framing rather than
 * plan-upsell framing.
 */
export function ChatPaywall({ returnPath }: { returnPath: string }) {
	return (
		<div className="mx-auto flex w-full max-w-2xl flex-col items-start gap-6 px-4 py-16">
			<div className="flex size-12 items-center justify-center border-2 border-primary bg-primary/10 text-primary">
				<Zap className="size-5" aria-hidden />
			</div>
			<div className="flex flex-col gap-2">
				<Heading>Out of AI credits</Heading>
				<p className="text-lg text-muted-foreground text-balance">
					This account is out of AI credits for the current billing period, so
					chat can&rsquo;t reply right now. Upgrade for more credits, or wait for
					the next period to reset.
				</p>
			</div>
			<UpgradeButton returnPath={returnPath} />
		</div>
	);
}
