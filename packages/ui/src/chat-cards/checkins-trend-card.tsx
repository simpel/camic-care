"use client";

import NumberFlow from "@number-flow/react";
import { CheckinsChart } from "./checkins-chart";
import { ChatCard, ChatCardPending, readToolOutput, type ChatCardProps } from "./chat-card";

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

/** Renders `checkins_trend` — the windowed summary as a headline sentence
 * plus the `CheckinsChart` over the full per-day series. Distinct from
 * `checkins_list`, which is the
 * individual check-ins rather than the shape of them (#116). `mode` picks
 * the shell (#122): see `ChatCardProps`. */
export function CheckinsTrendCard({ part, mode = "panel" }: ChatCardProps) {
	const { pending, failed, output } = readToolOutput<CheckinsTrendOutput>(part);
	if (failed) return null;
	if (pending) return <ChatCardPending label="Looking at your trend…" />;

	const windowDays = output?.windowDays ?? 90;
	const checkinCount = output?.checkinCount ?? 0;
	const averageRating = output?.averageRating ?? null;
	const points = output?.points ?? [];

	const content = (
		<>
			<ChatCard.Header title="Your mood trend" meta={`Last ${windowDays} days`} />
			{checkinCount === 0 ? (
				<ChatCard.Empty>No check-ins in this window yet.</ChatCard.Empty>
			) : (
				<ChatCard.Body>
					<div className="flex items-center gap-1 flex-wrap">
						<span>{TREND_LABEL[output?.trend ?? "new"]}</span>
						{averageRating !== null && (
							<>
								<span>· average</span>
								<NumberFlow value={averageRating} />
							</>
						)}
						<span>·</span>
						<NumberFlow value={checkinCount} />
						<span>check-in{checkinCount === 1 ? "" : "s"}</span>
					</div>
					<CheckinsChart
						data={points.map((point) => ({
							id: point.date,
							date: point.date,
							rating: point.avgRating,
							note: null,
						}))}
					/>
				</ChatCard.Body>
			)}
		</>
	);

	if (mode === "content") return content;
	return <ChatCard>{content}</ChatCard>;
}
