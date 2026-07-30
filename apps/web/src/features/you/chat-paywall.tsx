import Link from "next/link";
import { Lock } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Heading } from "@repo/ui/components/heading";
import { PAID_PLAN_NAME, PAID_PLAN_PRICE_USD } from "@/lib/pricing";

const CHAT_FEATURES = [
	"Talk through what's on your mind, with your session history and techniques as context",
	"Recalls your past sessions and mood check-ins so you don't have to repeat yourself",
	"Can log a mood check-in or save a summary right from the conversation",
	"Suggests techniques from the library when they fit what you're describing",
];

/**
 * Shown in place of the chat UI for free/anonymous users on a specific
 * /you/sessions/{slug} thread. Chat is a paid-tier feature (see
 * @/lib/pricing PAID_FEATURES), so this mirrors the upsell framing used on
 * /you/billing rather than redirecting away.
 */
export function ChatPaywall() {
	return (
		<div className="mx-auto flex w-full max-w-2xl flex-col items-start gap-6 px-4 py-16">
			<div className="flex size-12 items-center justify-center border-2 border-primary bg-primary/10 text-primary">
				<Lock className="size-5" aria-hidden />
			</div>
			<div className="flex flex-col gap-2">
				<Heading>Chat is part of {PAID_PLAN_NAME}</Heading>
				<p className="text-lg text-muted-foreground text-balance">
					Talk things through right here &mdash; it remembers your
					sessions, techniques, and check-ins, and can log a mood rating or save a
					summary as you go. Included in {PAID_PLAN_NAME}, ${PAID_PLAN_PRICE_USD}
					/month.
				</p>
			</div>
			<ul className="flex flex-col gap-2 text-sm text-muted-foreground">
				{CHAT_FEATURES.map((feature) => (
					<li key={feature} className="flex items-start gap-2">
						<span className="mt-2 size-1.5 shrink-0 bg-primary" aria-hidden />
						<span className="text-balance">{feature}</span>
					</li>
				))}
			</ul>
			<Button render={<Link href="/pricing" />} nativeButton={false}>
				Upgrade — {PAID_PLAN_NAME}
			</Button>
		</div>
	);
}
