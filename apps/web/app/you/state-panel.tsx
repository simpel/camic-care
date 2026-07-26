import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { getCheckinStreak, listRecentCheckins, MAX_MOOD_RATING } from "@repo/db/queries";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { relativeTime } from "@/lib/relative-time";
import { CheckinsChart } from "./checkins-chart";

function StatTile({
	label,
	value,
	hint,
}: {
	label: string;
	value: string;
	hint?: string;
}) {
	return (
		<div className="flex flex-col gap-1">
			<span className="text-sm font-medium text-muted-foreground">{label}</span>
			<span className="text-3xl font-semibold text-balance">{value}</span>
			{hint && <span className="text-sm text-muted-foreground text-balance">{hint}</span>}
		</div>
	);
}

/** How many recent check-ins the inline graph plots. Fewer than the old
 * standalone section showed, since it now sits in a third of the panel
 * width — a denser series in that space reads as noise rather than shape. */
const INLINE_CHART_POINTS = 10;

/**
 * "Where you're at" snapshot at the top of /you: the streak, the last score,
 * and the user's own recent check-in graph, all on one row — three views of
 * the same raw thing the user entered themselves, so all three are free.
 * Interpretation of that history (the windowed trend) moved out to
 * MoodTrendPanel in the paid row below.
 *
 * Every read here is cheap in-code SQL, no LLM call, so the panel renders
 * before the paid row underneath it resolves. Only the CTA differs by tier:
 * free users go to /pricing, because /you/session renders a paywall for them
 * rather than a usable session.
 */
export async function StatePanel({ userId, paid }: { userId: string; paid: boolean }) {
	const [streak, recentCheckins] = await Promise.all([
		getCheckinStreak(userId),
		listRecentCheckins(userId, INLINE_CHART_POINTS),
	]);

	const latestCheckin = recentCheckins[0] ?? null;

	return (
		<section className="flex flex-col gap-8 border-2 border-primary bg-primary/5 p-6 shadow-md sm:p-8">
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

			<Button
				size="lg"
				render={<Link href={paid ? "/you/session" : "/pricing"} />}
				nativeButton={false}
				className="self-start"
			>
				<MessageCircle /> {paid ? "Start new session" : "Upgrade to start a session"}
			</Button>
		</section>
	);
}
