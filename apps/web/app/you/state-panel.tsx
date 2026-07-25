import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { analyzeSessions, getCheckinStreak, listRecentCheckins, MAX_MOOD_RATING } from "@repo/db/queries";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { relativeTime } from "@/lib/relative-time";

const TREND_WINDOW_DAYS = 90;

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

const TREND_LABEL: Record<"up" | "down" | "steady" | "new", string> = {
	up: "Trending up",
	down: "Trending down",
	steady: "Holding steady",
	new: "Not enough data",
};

/**
 * "Where you're at" snapshot at the top of /you, plus the main nudge to
 * start a new session. Every number here is a cheap, in-code read (streak,
 * latest check-in, windowed mood average/trend) — no LLM call, so the page
 * stays fast even before the two-column section below loads. Shown to both
 * tiers (the stats are pure SQL, not paid-gated); only the bottom CTA
 * differs — paid users get a real "Start new session" link, free users get
 * an upgrade CTA, since /you/session renders a paywall for them rather than
 * a usable session.
 */
export async function StatePanel({ userId, paid }: { userId: string; paid: boolean }) {
	const [streak, recentCheckins, analysis] = await Promise.all([
		getCheckinStreak(userId),
		listRecentCheckins(userId, 1),
		analyzeSessions(userId, TREND_WINDOW_DAYS),
	]);

	const latestCheckin = recentCheckins[0] ?? null;
	const { mood } = analysis;

	return (
		<section className="flex flex-col gap-8 border-2 border-primary bg-primary/5 p-6 shadow-md sm:p-8">
			<div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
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
				<StatTile
					label={`Mood, last ${TREND_WINDOW_DAYS} days`}
					value={mood.checkinCount > 0 ? TREND_LABEL[mood.trend] : "Not enough data"}
					hint={
						mood.averageRating != null
							? `${mood.averageRating}/${MAX_MOOD_RATING} avg${
									mood.delta != null ? ` (${mood.delta > 0 ? "+" : ""}${mood.delta} vs. prior)` : ""
								}`
							: "Check in a few times to see a trend"
					}
				/>
			</div>

			{paid ? (
				<Button size="lg" render={<Link href="/you/session" />} nativeButton={false} className="self-start">
					<MessageCircle /> Start new session
				</Button>
			) : (
				<Button size="lg" render={<Link href="/pricing" />} nativeButton={false} className="self-start">
					<MessageCircle /> Upgrade to start a session
				</Button>
			)}
		</section>
	);
}
