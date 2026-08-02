"use client";

import {
	ChatCard,
	ChatCardPending,
	readToolOutput,
	shortDate,
	type ChatCardProps,
} from "./chat-card";

type TrendPoint = { date: string; avgRating: number; checkinCount: number };

type CheckinsTrendOutput = {
	windowDays?: number;
	checkinCount?: number;
	averageRating?: number | null;
	delta?: number | null;
	trend?: "up" | "down" | "steady" | "new";
	points?: TrendPoint[];
};

const TREND_LABEL: Record<NonNullable<CheckinsTrendOutput["trend"]>, string> = {
	up: "Trending up",
	down: "Trending down",
	steady: "Holding steady",
	new: "Just getting started",
};

/** How many of the most recent days the card lists. The full series comes
 * back on the tool result; charting it is the visual phase (#122). */
const VISIBLE_POINTS = 7;

/** Renders `checkins_trend` — the windowed summary plus the tail of the
 * per-day series. Distinct from `checkins_list`, which is the individual
 * check-ins rather than the shape of them (#116). */
export function CheckinsTrendCard({ part }: ChatCardProps) {
	const { pending, failed, output } = readToolOutput<CheckinsTrendOutput>(part);
	if (failed) return null;
	if (pending) return <ChatCardPending label="Looking at your trend…" />;

	const windowDays = output?.windowDays ?? 90;
	const checkinCount = output?.checkinCount ?? 0;
	const averageRating = output?.averageRating ?? null;
	const points = output?.points ?? [];
	const recent = points.slice(-VISIBLE_POINTS);

	return (
		<ChatCard>
			<ChatCard.Header title="Your mood trend" meta={`Last ${windowDays} days`} />
			{checkinCount === 0 ? (
				<ChatCard.Empty>No check-ins in this window yet.</ChatCard.Empty>
			) : (
				<ChatCard.Body>
					<p>
						{TREND_LABEL[output?.trend ?? "new"]}
						{averageRating !== null && ` · average ${averageRating}`}
						{` · ${checkinCount} check-in${checkinCount === 1 ? "" : "s"}`}
					</p>
					{recent.map((point) => (
						<div key={point.date} className="flex items-baseline justify-between gap-3 text-xs">
							<span className="text-muted-foreground">{shortDate(point.date)}</span>
							<span className="tabular-nums">{point.avgRating}</span>
						</div>
					))}
				</ChatCard.Body>
			)}
			<ChatCard.Footer href="/you/check-ins">All check-ins</ChatCard.Footer>
		</ChatCard>
	);
}
