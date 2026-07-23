import Link from "next/link";
import { History } from "lucide-react";
import { listRecentCheckins, listUnifiedSessions } from "@repo/db/queries";
import { relativeTime } from "@/lib/relative-time";
import { SessionSourceBadge } from "./session-source-badge";
import { CheckinsChart } from "./checkins-chart";

const RECENT_SESSIONS_LIMIT = 6;

async function RecentSessions({ userId }: { userId: string }) {
	const sessions = await listUnifiedSessions(userId, RECENT_SESSIONS_LIMIT);

	return (
		<section className="flex flex-col gap-4">
			<h2 className="text-2xl font-semibold">Recent sessions</h2>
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
		</section>
	);
}

async function CheckinsSection({ userId }: { userId: string }) {
	const checkins = await listRecentCheckins(userId);

	return (
		<section className="flex flex-col gap-4">
			<h2 className="text-2xl font-semibold">Recent check-ins</h2>
			{checkins.length === 0 ? (
				<p className="text-muted-foreground text-balance">
					No mood check-ins yet — Claude or the in-app chat can log one as you talk.
				</p>
			) : (
				<CheckinsChart
					data={[...checkins].reverse().map((c) => ({
						id: c.id,
						date: c.createdAt.toISOString(),
						rating: c.rating,
						note: c.note,
					}))}
				/>
			)}
		</section>
	);
}

/** Two-column body of the paid /you dashboard: past sessions on the left,
 * the mood check-in graph on the right. Each column fetches independently
 * so one being empty never blocks the other from rendering. */
export function DashboardGrid({ userId }: { userId: string }) {
	return (
		<div className="grid grid-cols-1 gap-12 lg:grid-cols-2 lg:gap-8">
			<RecentSessions userId={userId} />
			<CheckinsSection userId={userId} />
		</div>
	);
}
