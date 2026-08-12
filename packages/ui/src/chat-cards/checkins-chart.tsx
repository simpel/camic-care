"use client";

import { Line, LineChart, YAxis } from "recharts";
import type { DotProps } from "recharts";
import { MAX_MOOD_RATING, MIN_MOOD_RATING } from "@repo/db/constants";
import { ChartContainer, type ChartConfig } from "@repo/ui/shadcn/components/ui/chart";
import {
	HoverCard,
	HoverCardContent,
	HoverCardTrigger,
} from "@repo/ui/shadcn/components/ui/hover-card";
import { shortDate } from "./chat-card";

const chartConfig = {
	rating: {
		label: "Mood",
		color: "var(--chart-1)",
	},
} satisfies ChartConfig;

export type CheckinPoint = { id: string; date: string; rating: number; note: string | null };

function formatDate(value: string) {
	return new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function CheckinDot(props: DotProps & { payload?: CheckinPoint }) {
	const { cx, cy, payload } = props;
	if (cx == null || cy == null || !payload) return null;

	return (
		<HoverCard>
			<HoverCardTrigger
				delay={0}
				render={
					<circle cx={cx} cy={cy} r={10} fill="transparent" stroke="none" className="cursor-pointer" />
				}
			/>
			<circle
				cx={cx}
				cy={cy}
				r={4}
				fill="var(--color-rating)"
				stroke="var(--background)"
				strokeWidth={1.5}
				className="pointer-events-none"
			/>
			<HoverCardContent className="w-auto max-w-64">
				<div className="flex flex-col gap-1">
					<span className="text-xs text-muted-foreground">{shortDate(payload.date)}</span>
					<span className="text-sm font-semibold text-foreground">
						{Number(payload.rating).toFixed(1)} / {MAX_MOOD_RATING}
					</span>
					{payload.note && (
						<span className="text-sm text-muted-foreground text-balance">{payload.note}</span>
					)}
				</div>
			</HoverCardContent>
		</HoverCard>
	);
}

/** Line chart of a user's most recent mood check-ins, oldest to newest.
 * Fixed to the real rating scale (not auto-scaled to the data's min/max) so
 * a flat run of high or low ratings doesn't visually read as volatile. */
export function CheckinsChart({
	data,
	flushRight = false,
}: {
	data: CheckinPoint[];
	/** Run the line all the way to the right edge with no inset, for when the
	 * chart sits flush against a container border. The dot radius is dropped
	 * to 0 on that side's last point via `margin.right = 0`, so the line
	 * terminates exactly on the border rather than stopping short of it. */
	flushRight?: boolean;
}) {
	return (
		<ChartContainer
			config={chartConfig}
			className={flushRight ? "aspect-auto h-24 w-full border-none" : "aspect-auto h-56 w-full border-none"}
		>
			<LineChart
				data={data}
				margin={flushRight ? { top: 6, bottom: 6, left: 0, right: 0 } : { top: 8, bottom: 8, left: 8, right: 8 }}
			>
				<YAxis domain={[MIN_MOOD_RATING, MAX_MOOD_RATING]} hide />
				<Line
					dataKey="rating"
					type="monotone"
					stroke="var(--color-rating)"
					strokeWidth={2}
					dot={<CheckinDot />}
					activeDot={false}
					isAnimationActive={false}
				/>
			</LineChart>
		</ChartContainer>
	);
}
