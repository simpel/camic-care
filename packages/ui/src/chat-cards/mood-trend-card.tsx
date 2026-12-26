"use client";

import type { CheckinTrend } from "@repo/db/queries";
import { StatTile } from "@repo/ui/components/stat-tile";
import { ChatCard } from "./chat-card";
import { CheckinsChart } from "./checkins-chart";

const ONE_DECIMAL = { minimumFractionDigits: 1, maximumFractionDigits: 1 } as const;

const DIRECTION = { up: "up", down: "down", steady: "flat", new: null } as const;

/** Check-ins over a window: the average, how many, and a line by day. */
export function MoodTrendCard({ data }: { data: CheckinTrend }) {
	const direction = DIRECTION[data.trend];
	const { delta, priorAverageRating: prior } = data;
	const trend =
		direction && delta !== null && prior
			? { direction, deltaPct: (delta / prior) * 100 }
			: undefined;
	return (
		<ChatCard component="MoodTrendCard">
			<ChatCard.Header title={`Your last ${data.windowDays} days`} />
			{data.points.length === 0 || data.averageRating === null ? (
				<ChatCard.Empty>No check-ins in this stretch yet.</ChatCard.Empty>
			) : (
				<ChatCard.Body>
					<div className="flex items-start gap-8">
						<StatTile
							label="Average mood"
							value={data.averageRating}
							format={ONE_DECIMAL}
							trend={trend}
						/>
						<StatTile label="Check-ins" value={data.checkinCount} />
					</div>
					<CheckinsChart
						data={data.points.map((point) => ({
							id: point.date,
							date: point.date,
							rating: point.avgRating,
							note: null,
						}))}
					/>
				</ChatCard.Body>
			)}
		</ChatCard>
	);
}
