import Link from "next/link";
import { History } from "lucide-react";
import { listUnifiedSessions } from "@repo/db/queries";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@repo/ui/shadcn/components/ui/card";
import { relativeTime } from "@/lib/relative-time";
import { SessionSourceBadge } from "./session-source-badge";
import { MoodTrendPanel } from "./mood-trend-panel";
import { DummyRows, PaidLock } from "./paid-lock";

const RECENT_SESSIONS_LIMIT = 6;

async function RecentSessions({ userId }: { userId: string }) {
	const sessions = await listUnifiedSessions(userId, RECENT_SESSIONS_LIMIT);

	return (
		<Card>
			<CardHeader>
				<CardDescription>Sessions</CardDescription>
				<CardTitle className="text-xl">Recent sessions</CardTitle>
			</CardHeader>
			<CardContent className="flex flex-col gap-4">
				{sessions.length === 0 ? (
					<p className="text-muted-foreground text-balance">
						Nothing here yet — start a session and it&rsquo;ll show up here.
					</p>
				) : (
					<div className="flex flex-col gap-4">
						{sessions.map((item) => (
							<Link
								key={`${item.source}-${item.id}`}
								href={`/you/sessions/${item.slug ?? item.id}`}
								className="group flex items-baseline justify-between gap-4"
							>
								<div className="flex flex-col gap-1">
									<span className="font-medium group-hover:underline">{item.title}</span>
									<SessionSourceBadge source={item.source} />
								</div>
								<span className="shrink-0 text-sm text-muted-foreground">
									{relativeTime(item.date)}
								</span>
							</Link>
						))}
					</div>
				)}
				<Link
					href="/you/sessions"
					className="inline-flex items-center gap-1.5 self-start text-sm text-muted-foreground hover:text-foreground hover:underline"
				>
					<History className="size-3.5" aria-hidden /> View all sessions
				</Link>
			</CardContent>
		</Card>
	);
}

/**
 * The paid row of the /you dashboard, below the free StatePanel: the windowed
 * mood trend and the session history. For a free user both render as
 * `PaidLock` panels — dummy content behind a gradient, one message, one CTA —
 * so the row reads as a single consistent "here's what upgrading gets you"
 * band rather than two differently-shaped teases.
 *
 * The check-in graph deliberately isn't here any more: it's the user's own
 * raw data, so it moved up into StatePanel next to the streak and last score,
 * leaving this row to hold only interpretation.
 */
export function DashboardGrid({ userId, paid }: { userId: string; paid: boolean }) {
	return (
		<div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:gap-8">
			<MoodTrendPanel userId={userId} paid={paid} />
			{paid ? (
				<RecentSessions userId={userId} />
			) : (
				<PaidLock
					eyebrow="Sessions"
					title="Recent sessions"
					message="Talk things through in-app, and every session is saved here to revisit — plus AI insight into your patterns and what's actually helping."
					preview={<DummyRows />}
				/>
			)}
		</div>
	);
}
