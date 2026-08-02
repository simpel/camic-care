import Link from "next/link";
import { getCheckinStreak, listRecentCheckins, MAX_MOOD_RATING } from "@repo/db/queries";
import { relativeTime } from "@/lib/relative-time";
import { CheckinsChart } from "@repo/ui/chat-cards/checkins-chart";

function StatTile({ label, value, hint }: { label: string; value: string; hint?: string }) {
	return (
		<div className="flex flex-col gap-1">
			<span className="text-sm font-medium text-muted-foreground">{label}</span>
			<span className="text-3xl font-semibold text-balance">{value}</span>
			{hint && <span className="text-sm text-muted-foreground text-balance">{hint}</span>}
		</div>
	);
}

/** How many recent check-ins the inline graph plots. Fewer than the full
 * history at /check-ins, since this sits in a third of the panel width. */
const INLINE_CHART_POINTS = 10;

/**
 * /you's lead-in to /check-ins: the streak, the last score, and a glance at
 * the recent graph — the raw facts a user entered themselves, so all three
 * are free (see docs/decisions/checkin-vs-session.md). The full sortable
 * history and per-check-in detail live at /check-ins.
 */
export async function CheckinsLeadIn({ userId }: { userId: string }) {
	const [streak, recentCheckins] = await Promise.all([
		getCheckinStreak(userId),
		listRecentCheckins(userId, INLINE_CHART_POINTS),
	]);

	const latestCheckin = recentCheckins[0] ?? null;

	return (
		<section className="flex flex-col gap-8 border-2 border-border p-6 sm:p-8">
			<div className="grid grid-cols-1 items-center gap-6 sm:grid-cols-3">
				<StatTile
					label="Check-in streak"
					value={streak.current > 0 ? `${streak.current} day${streak.current === 1 ? "" : "s"}` : "No active streak"}
					hint={streak.longest > streak.current ? `Best: ${streak.longest} days` : undefined}
				/>
				<StatTile
					label="Last check-in"
					value={latestCheckin ? `${latestCheckin.rating}/${MAX_MOOD_RATING}` : "—"}
					hint={latestCheckin ? relativeTime(latestCheckin.createdAt) : "No check-ins yet"}
				/>

				{/* The graph bleeds through the panel's right padding so the line
				    ends flush against the panel border instead of stopping short
				    of it — hence the negative right margin matching the section's
				    own padding, and CheckinsChart's zero horizontal margins. */}
				<div className="-mr-6 flex flex-col gap-1 sm:-mr-8">
					<span className="text-sm font-medium text-muted-foreground">Recent check-ins</span>
					{recentCheckins.length >= 2 ? (
						<CheckinsChart
							flushRight
							data={[...recentCheckins].reverse().map((c) => ({
								id: c.id,
								date: c.createdAt.toISOString(),
								rating: c.rating,
								note: c.note,
							}))}
						/>
					) : (
						<span className="pr-6 text-sm text-muted-foreground text-balance sm:pr-8">
							{latestCheckin
								? "Check in again and a trend line will start to appear here."
								: "Use the check-in above and your history will plot here."}
						</span>
					)}
				</div>
			</div>

			<Link href="/you/check-ins" className="self-start text-sm font-medium underline">
				View all check-ins
			</Link>
		</section>
	);
}
