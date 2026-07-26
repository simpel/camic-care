import { analyzeSessions, MAX_MOOD_RATING } from "@repo/db/queries";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@repo/ui/shadcn/components/ui/card";
import { DummyTrend, PaidLock } from "./paid-lock";

export const TREND_WINDOW_DAYS = 90;

const TREND_LABEL: Record<"up" | "down" | "steady" | "new", string> = {
	up: "Trending up",
	down: "Trending down",
	steady: "Holding steady",
	new: "Not enough data",
};

/**
 * The windowed mood trend, as a paid panel of its own.
 *
 * It used to be the third tile in StatePanel next to the streak and last
 * check-in, which put it on the free side of the line. It doesn't belong
 * there: a streak and a last score are raw facts the user themselves
 * entered, while "trending down over 90 days, +0.4 vs. the prior window" is
 * an *interpretation* of that history compared against itself — the same
 * thing `sessionAnalysis` is gated on for the MCP tools. Free users log and
 * see their own check-ins; reading a trend out of them is Deep Analytics.
 *
 * `analyzeSessions` is still pure SQL with no LLM call, so the gate here is
 * about which tier the interpretation belongs to, not about cost.
 */
export async function MoodTrendPanel({ userId, paid }: { userId: string; paid: boolean }) {
	if (!paid) {
		return (
			<PaidLock
				eyebrow="Trend"
				title={`Mood, last ${TREND_WINDOW_DAYS} days`}
				message={`See which way your mood is heading over ${TREND_WINDOW_DAYS} days, and how this window compares with the one before it.`}
				preview={<DummyTrend />}
			/>
		);
	}

	const { mood } = await analyzeSessions(userId, TREND_WINDOW_DAYS);

	return (
		<Card>
			<CardHeader>
				<CardDescription>Trend</CardDescription>
				<CardTitle className="text-xl">Mood, last {TREND_WINDOW_DAYS} days</CardTitle>
			</CardHeader>
			<CardContent className="flex flex-col gap-1">
				<span className="text-3xl font-semibold text-balance">
					{mood.checkinCount > 0 ? TREND_LABEL[mood.trend] : "Not enough data"}
				</span>
				<span className="text-sm text-muted-foreground text-balance">
					{mood.averageRating != null
						? `${mood.averageRating}/${MAX_MOOD_RATING} avg${
								mood.delta != null ? ` (${mood.delta > 0 ? "+" : ""}${mood.delta} vs. prior)` : ""
							}`
						: "Check in a few times to see a trend"}
				</span>
			</CardContent>
		</Card>
	);
}
