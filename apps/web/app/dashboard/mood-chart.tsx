"use client";

import { Line, LineChart, YAxis } from "recharts";
import type { DotProps } from "recharts";
import { ChartContainer, type ChartConfig } from "@repo/ui/shadcn/components/ui/chart";
import {
	HoverCard,
	HoverCardContent,
	HoverCardTrigger,
} from "@repo/ui/shadcn/components/ui/hover-card";

const chartConfig = {
	rating: {
		label: "Mood",
		color: "var(--primary)",
	},
} satisfies ChartConfig;

type MoodPoint = { date: string; rating: number | null; note: string | null };

function formatDate(value: string) {
	return new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function MoodDot(props: DotProps & { payload?: MoodPoint }) {
	const { cx, cy, payload } = props;
	if (cx == null || cy == null || !payload || payload.rating == null) return null;

	return (
		<HoverCard>
			<HoverCardTrigger
				delay={0}
				render={
					<circle
						cx={cx}
						cy={cy}
						r={10}
						fill="transparent"
						stroke="none"
						className="cursor-pointer"
					/>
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
			<HoverCardContent className="w-auto">
				<div className="flex flex-col gap-1">
					<span className="text-xs text-muted-foreground">{formatDate(payload.date)}</span>
					<span className="text-sm font-normal text-foreground">
						Felt a <span className="font-semibold">{payload.rating}</span> out of 5
					</span>
					{payload.note && (
						<span className="max-w-56 text-sm text-muted-foreground">
							&ldquo;{payload.note}&rdquo;
						</span>
					)}
				</div>
			</HoverCardContent>
		</HoverCard>
	);
}

export function MoodChart({ data }: { data: MoodPoint[] }) {
	return (
		<ChartContainer config={chartConfig} className="aspect-auto h-56 w-full border-none">
			<LineChart data={data} margin={{ top: 8, bottom: 8, left: 8, right: 8 }}>
				<YAxis domain={[1, 5]} hide />
				<Line
					dataKey="rating"
					type="monotone"
					stroke="var(--color-rating)"
					strokeWidth={2}
					connectNulls
					dot={<MoodDot />}
					activeDot={false}
					isAnimationActive={false}
				/>
			</LineChart>
		</ChartContainer>
	);
}
