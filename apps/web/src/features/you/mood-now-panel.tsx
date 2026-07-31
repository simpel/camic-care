import { analyzeSessions, listRecentCheckins, MAX_MOOD_RATING } from "@repo/db/queries";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@repo/ui/shadcn/components/ui/card";
import { relativeTime } from "@/lib/relative-time";
import { DummyTrend, PaidLock } from "./paid-lock";

export const MOOD_NOW_WINDOW_DAYS = 90;

const TREND_SENTENCE: Record<"up" | "down" | "steady" | "new", string> = {
	up: "trending up",
	down: "trending down",
	steady: "holding steady",
	new: "just getting started",
};

/**
 * The lead block on /you: the paid dashboard "starts with an insights block"
 * answering "this is how you feel at the moment" — the latest check-in plus
 * the {MOOD_NOW_WINDOW_DAYS}-day trend read out of it (replaces the old
 * MoodTrendPanel, moved here and reframed around the *current* state rather
 * than only the windowed trend).
 *
 * Interpreting check-in history (as opposed to logging or reading the raw
 * points) is paid (With Insights) — see FEATURE_TIER's doc comment — so free users
 * get the same PaidLock pattern used everywhere else on /you, as the first
 * thing they see rather than an empty dashboard (see
 * docs/decisions/checkin-vs-session.md's closing note on why a locked
 * teaser beats a blank one).
 *
 * `analyzeSessions` is pure SQL with no LLM call, so the gate is about
 * which tier the interpretation belongs to, not about cost.
 */
export async function MoodNowPanel({ userId, paid }: { userId: string; paid: boolean }) {
	if (!paid) {
		return (
			<PaidLock
				eyebrow="Right now"
				title="This is how you're doing"
				message="See your current state and which way it's heading, built from your own check-ins and sessions."
				preview={<DummyTrend />}
				returnPath="/you"
			/>
		);
	}

	const [recent, { mood }] = await Promise.all([
		listRecentCheckins(userId, 1),
		analyzeSessions(userId, MOOD_NOW_WINDOW_DAYS),
	]);
	const lastCheckin = recent[0] ?? null;

	return (
		<Card>
			<CardHeader>
				<CardDescription>Right now</CardDescription>
				<CardTitle className="text-xl">This is how you&rsquo;re doing</CardTitle>
			</CardHeader>
			<CardContent className="flex flex-col gap-1">
				{lastCheckin ? (
					<>
						<span className="text-3xl font-semibold text-balance">
							{lastCheckin.rating}/{MAX_MOOD_RATING}
						</span>
						<span className="text-sm text-muted-foreground text-balance">
							{relativeTime(lastCheckin.createdAt)}
							{mood.checkinCount > 0 && ` · ${TREND_SENTENCE[mood.trend]} over the last ${MOOD_NOW_WINDOW_DAYS} days`}
							{mood.averageRating != null && ` (${mood.averageRating}/${MAX_MOOD_RATING} avg)`}
						</span>
					</>
				) : (
					<span className="text-sm text-muted-foreground text-balance">
						Check in below and this is where you&rsquo;ll see how it&rsquo;s trending.
					</span>
				)}
			</CardContent>
		</Card>
	);
}
