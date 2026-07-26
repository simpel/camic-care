import Link from "next/link";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@repo/ui/shadcn/components/ui/card";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { PAID_PLAN_NAME, PAID_PLAN_PRICE_USD } from "@/lib/pricing";

/**
 * The only route from a check-in to a session — see
 * docs/decisions/checkin-vs-session.md: "a check-in must never silently
 * become a session." Templated, code-only copy: no LLM call on this path,
 * ever. A session is offered, not entered — paid users get a plain link to
 * /you/session (an ephemeral, template-based greeting waits there; nothing
 * happens until they send a first message themselves), free users get the
 * same upgrade pitch used by the dashboard's PaidLock panels, reusing
 * PAID_PLAN_NAME/PAID_PLAN_PRICE_USD from @/lib/pricing.
 */
export function SessionOfferCard({ paid }: { paid: boolean }) {
	return (
		<Card>
			<CardHeader>
				<CardDescription>Want to talk it through?</CardDescription>
				<CardTitle className="text-xl">
					{paid ? "Start a session, if you'd like" : `Sessions are part of ${PAID_PLAN_NAME}`}
				</CardTitle>
			</CardHeader>
			<CardContent className="flex flex-col gap-4">
				<p className="text-sm text-muted-foreground text-balance">
					{paid
						? "Your check-in is already saved — there's nothing else to do here. If there's more on your mind, a session is one place to bring it, whenever (and if) you want."
						: `Your check-in is already saved — there's nothing else to do here. If you ever want to talk something through, ${PAID_PLAN_NAME} adds real sessions and in-app chat.`}
				</p>
				{paid ? (
					<Button render={<Link href="/you/session" />} nativeButton={false} className="self-start">
						Start a session
					</Button>
				) : (
					<Button render={<Link href="/pricing" />} nativeButton={false} className="self-start">
						Upgrade to {PAID_PLAN_NAME} — ${PAID_PLAN_PRICE_USD}/mo
					</Button>
				)}
			</CardContent>
		</Card>
	);
}
