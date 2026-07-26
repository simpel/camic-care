import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { listUnifiedSessions } from "@repo/db/queries";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@repo/ui/shadcn/components/ui/card";
import { PAID_PLAN_NAME } from "@/lib/pricing";
import { relativeTime } from "@/lib/relative-time";

const RECENT_PREVIEW = 2;

/**
 * /you's lead-in to a session: paid users get a start button plus their
 * most recent sessions (if any); free users get the upgrade pitch. This is
 * deliberately the more visually prominent card on the page (border-primary)
 * — starting a session is the product's core paid action, and this is the
 * "clear lead-in" for it. Starting one is always the user's own move;
 * nothing here creates a ChatThread itself (see
 * docs/decisions/checkin-vs-session.md).
 */
export async function SessionLeadIn({ userId, paid }: { userId: string; paid: boolean }) {
	if (!paid) {
		return (
			<Card className="border-2 border-primary bg-primary/5 shadow-md">
				<CardHeader>
					<CardDescription>Sessions</CardDescription>
					<CardTitle className="text-xl">Talk it through with Claude</CardTitle>
				</CardHeader>
				<CardContent className="flex flex-col gap-4">
					<p className="text-sm text-muted-foreground text-balance">
						Sessions — real, open-ended conversations with Claude — are part of {PAID_PLAN_NAME}.
					</p>
					<Button render={<Link href="/pricing" />} nativeButton={false} className="self-start">
						Upgrade to {PAID_PLAN_NAME}
					</Button>
				</CardContent>
			</Card>
		);
	}

	const recentSessions = await listUnifiedSessions(userId, RECENT_PREVIEW);

	return (
		<Card className="border-2 border-primary bg-primary/5 shadow-md">
			<CardHeader>
				<CardDescription>Sessions</CardDescription>
				<CardTitle className="text-xl">Ready to talk it through?</CardTitle>
			</CardHeader>
			<CardContent className="flex flex-col gap-4">
				{recentSessions.length > 0 ? (
					<div className="flex flex-col gap-2">
						{recentSessions.map((s) => (
							<Link
								key={`${s.source}-${s.id}`}
								href={`/you/sessions/${s.slug ?? s.id}`}
								className="flex items-baseline justify-between gap-4 text-sm hover:underline"
							>
								<span className="truncate font-medium">{s.title}</span>
								<span className="shrink-0 text-muted-foreground">{relativeTime(s.date)}</span>
							</Link>
						))}
						<Link
							href="/you/sessions"
							className="text-sm text-muted-foreground hover:text-foreground hover:underline"
						>
							See all sessions
						</Link>
					</div>
				) : (
					<p className="text-sm text-muted-foreground text-balance">
						Nothing yet — whenever there&rsquo;s something on your mind, start here.
					</p>
				)}
				<Button render={<Link href="/you/session" />} nativeButton={false} className="self-start">
					<MessageCircle /> Start a session
				</Button>
			</CardContent>
		</Card>
	);
}
