"use client";

import { Line, LineChart, YAxis } from "recharts";
import type { DotProps } from "recharts";
import type { GetInsightResult, ThemesInsight } from "@repo/ai/insights";
import { INSIGHT_LEARN_SLUGS } from "@repo/ai/insights/kinds";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/shadcn/components/ui/card";
import { ChartContainer, type ChartConfig } from "@repo/ui/shadcn/components/ui/chart";
import {
	HoverCard,
	HoverCardContent,
	HoverCardTrigger,
} from "@repo/ui/shadcn/components/ui/hover-card";
import { InsightEmptyState, InsightUnavailable, LearnLinksFooter, StaleBadge } from "./insight-ui";

type ThemesCardProps = {
	result: GetInsightResult<"themes"> | null;
};

const chartConfig = {
	toneScore: { label: "Tone", color: "var(--chart-1)" },
	avgRating: { label: "Mood", color: "var(--chart-2)" },
} satisfies ChartConfig;

type TrajectoryRow = {
	weekStart: string;
	toneScore: number | null;
	toneSummary: string | null;
	avgRating: number | null;
	checkinCount: number;
};

function mergeSeries(
	trajectory: ThemesInsight["trajectory"],
	moodSeries: ThemesInsight["moodSeries"],
): TrajectoryRow[] {
	const byWeek = new Map<string, TrajectoryRow>();
	for (const point of trajectory) {
		byWeek.set(point.weekStart, {
			weekStart: point.weekStart,
			toneScore: point.toneScore,
			toneSummary: point.toneSummary,
			avgRating: null,
			checkinCount: 0,
		});
	}
	for (const point of moodSeries) {
		const row = byWeek.get(point.weekStart) ?? {
			weekStart: point.weekStart,
			toneScore: null,
			toneSummary: null,
			avgRating: null,
			checkinCount: 0,
		};
		row.avgRating = point.avgRating;
		row.checkinCount = point.checkinCount;
		byWeek.set(point.weekStart, row);
	}
	return [...byWeek.values()].sort((a, b) => (a.weekStart < b.weekStart ? -1 : 1));
}

function formatWeek(value: string) {
	return new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function TrajectoryDot(props: DotProps & { payload?: TrajectoryRow }) {
	const { cx, cy, payload } = props;
	if (cx == null || cy == null || !payload || payload.toneScore == null) return null;

	return (
		<HoverCard>
			<HoverCardTrigger
				delay={0}
				render={<circle cx={cx} cy={cy} r={10} fill="transparent" stroke="none" className="cursor-pointer" />}
			/>
			<circle
				cx={cx}
				cy={cy}
				r={4}
				fill="var(--color-toneScore)"
				stroke="var(--background)"
				strokeWidth={1.5}
				className="pointer-events-none"
			/>
			<HoverCardContent className="w-auto">
				<div className="flex flex-col gap-1">
					<span className="text-xs text-muted-foreground">Week of {formatWeek(payload.weekStart)}</span>
					<span className="text-sm text-foreground">{payload.toneSummary}</span>
					{payload.avgRating != null && (
						<span className="text-xs text-muted-foreground">
							Avg mood that week: {payload.avgRating}/5 ({payload.checkinCount} check-in
							{payload.checkinCount === 1 ? "" : "s"})
						</span>
					)}
				</div>
			</HoverCardContent>
		</HoverCard>
	);
}

export function ThemesCard({ result }: ThemesCardProps) {
	const payload = result?.payload;
	const hasThemes = !!payload && payload.themes.length > 0;
	const merged = mergeSeries(payload?.trajectory ?? [], payload?.moodSeries ?? []);

	return (
		<Card>
			<CardHeader>
				<div className="flex items-start justify-between gap-2">
					<CardDescription>Insight</CardDescription>
					<StaleBadge stale={result?.stale ?? false} />
				</div>
				<CardTitle className="text-xl">Themes &amp; emotional trajectory</CardTitle>
			</CardHeader>
			<CardContent className="flex flex-col gap-6">
				{!result ? (
					<InsightUnavailable />
				) : !hasThemes ? (
					<InsightEmptyState
						title="Not enough sessions yet"
						hint="Talk things through with Claude or the in-app chat a couple more times, and recurring themes will start showing up here."
					/>
				) : (
					<>
						{merged.length > 0 && (
							<ChartContainer config={chartConfig} className="aspect-auto h-48 w-full border-none">
								<LineChart data={merged} margin={{ top: 8, bottom: 8, left: 8, right: 8 }}>
									<YAxis yAxisId="tone" domain={[-1, 1]} hide />
									<YAxis yAxisId="mood" domain={[1, 5]} hide orientation="right" />
									<Line
										yAxisId="tone"
										dataKey="toneScore"
										type="monotone"
										stroke="var(--color-toneScore)"
										strokeWidth={2}
										connectNulls
										dot={<TrajectoryDot />}
										activeDot={false}
										isAnimationActive={false}
									/>
									<Line
										yAxisId="mood"
										dataKey="avgRating"
										type="monotone"
										stroke="var(--color-avgRating)"
										strokeWidth={2}
										strokeDasharray="4 3"
										connectNulls
										dot={false}
										activeDot={false}
										isAnimationActive={false}
									/>
								</LineChart>
							</ChartContainer>
						)}
						<ul className="flex flex-col gap-4">
							{payload.themes.map((theme) => (
								<li key={theme.label} className="flex flex-col gap-1">
									<div className="flex items-baseline justify-between gap-4">
										<span className="font-medium">{theme.label}</span>
										<span className="shrink-0 text-xs text-muted-foreground">
											{theme.sessionCount} session{theme.sessionCount === 1 ? "" : "s"} &middot;{" "}
											{formatWeek(theme.firstSeen)}&ndash;{formatWeek(theme.lastSeen)}
										</span>
									</div>
									<p className="text-sm text-muted-foreground text-balance">{theme.description}</p>
								</li>
							))}
						</ul>
					</>
				)}
			</CardContent>
			<LearnLinksFooter slugs={INSIGHT_LEARN_SLUGS.themes} />
		</Card>
	);
}
