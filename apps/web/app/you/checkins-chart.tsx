"use client";

import { Line, LineChart, YAxis } from "recharts";
import type { DotProps } from "recharts";
import { ChartContainer, type ChartConfig } from "@repo/ui/shadcn/components/ui/chart";
import {
	HoverCard,
	HoverCardContent,
	HoverCardTrigger,
} from "@repo/ui/shadcn/components/ui/hover-card";

// Mirrors MIN_MOOD_RATING/MAX_MOOD_RATING in @repo/db/queries — not imported
// directly, since that package pulls in the Prisma/pg client (Node-only
// modules like `fs`/`net`/`tls`) which can't bundle into this client
// component's browser chunk.
const MIN_MOOD_RATING = 1;
const MAX_MOOD_RATING = 10;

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
					<span className="text-xs text-muted-foreground">{formatDate(payload.date)}</span>
					<span className="text-sm font-semibold text-foreground">
						{payload.rating}/{MAX_MOOD_RATING}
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
export function CheckinsChart({ data }: { data: CheckinPoint[] }) {
	return (
		<ChartContainer config={chartConfig} className="aspect-auto h-56 w-full border-none">
			<LineChart data={data} margin={{ top: 8, bottom: 8, left: 8, right: 8 }}>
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
