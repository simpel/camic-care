"use client";

import { AlertTriangle, Sparkles } from "lucide-react";
import { Bar, BarChart, XAxis, YAxis } from "recharts";
import type { GetInsightResult, PatternsInsight, TimeOfDayBucket } from "@repo/ai/insights";
import { INSIGHT_LEARN_SLUGS } from "@repo/ai/insights/kinds";
import { getNormativeNotes } from "@repo/ai/insights/normative-notes";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/shadcn/components/ui/card";
import {
	ChartContainer,
	ChartTooltip,
	ChartTooltipContent,
	type ChartConfig,
} from "@repo/ui/shadcn/components/ui/chart";
import { InsightEmptyState, InsightUnavailable, LearnLinksFooter, StaleBadge } from "./insight-ui";

type PatternsCardProps = {
	result: GetInsightResult<"patterns"> | null;
};

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const TIME_OF_DAY_ORDER: TimeOfDayBucket[] = ["morning", "afternoon", "evening", "night"];
const TIME_OF_DAY_LABELS: Record<TimeOfDayBucket, string> = {
	morning: "Morning",
	afternoon: "Afternoon",
	evening: "Evening",
	night: "Night",
};

const weekdayChartConfig = {
	avgRating: { label: "Avg mood", color: "var(--chart-1)" },
} satisfies ChartConfig;

function buildWeekdayRows(weekday: PatternsInsight["weekday"]) {
	const byDay = new Map(weekday.map((w) => [w.weekday, w]));
	return WEEKDAY_LABELS.map((label, index) => {
		const entry = byDay.get(index);
		return { label, avgRating: entry?.avgRating ?? 0, checkinCount: entry?.checkinCount ?? 0 };
	});
}

export function PatternsCard({ result }: PatternsCardProps) {
	const payload = result?.payload;
	const hasWeekday = !!payload && payload.weekday.length > 0;
	const hasTimeOfDay = !!payload && payload.timeOfDay.length > 0;
	const hasTriggersOrGoals = !!payload && (payload.triggers.length > 0 || payload.goals.length > 0);
	const hasAnything = hasWeekday || hasTimeOfDay || hasTriggersOrGoals;

	const weekdayRows = buildWeekdayRows(payload?.weekday ?? []);
	const timeOfDayByBucket = new Map((payload?.timeOfDay ?? []).map((t) => [t.bucket, t]));
	const normativeNotes = payload ? getNormativeNotes(payload) : [];

	return (
		<Card>
			<CardHeader>
				<div className="flex items-start justify-between gap-2">
					<CardDescription>Insight</CardDescription>
					<StaleBadge stale={result?.stale ?? false} />
				</div>
				<CardTitle className="text-xl">Patterns, triggers &amp; goals</CardTitle>
			</CardHeader>
			<CardContent className="flex flex-col gap-6">
				{!result ? (
					<InsightUnavailable />
				) : !hasAnything ? (
					<InsightEmptyState
						title="Not enough check-ins yet"
						hint="A handful of mood check-ins spread across different days will start surfacing weekday and time-of-day patterns here."
					/>
				) : (
					<>
						{payload.earlyWarning?.active && (
							<div className="flex items-start gap-3 border-2 border-warning bg-warning/10 p-4 text-sm">
								<AlertTriangle className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
								<p className="text-balance">{payload.earlyWarning.message}</p>
							</div>
						)}

						{normativeNotes.map((note) => (
							<div
								key={note}
								className="flex items-start gap-3 rounded-md bg-muted/50 p-3 text-sm text-muted-foreground"
							>
								<Sparkles className="mt-0.5 size-4 shrink-0" aria-hidden />
								<p className="text-balance">{note}</p>
							</div>
						))}

						{hasWeekday && (
							<div className="flex flex-col gap-2">
								<span className="text-xs font-medium text-muted-foreground">By day of week</span>
								<ChartContainer config={weekdayChartConfig} className="aspect-auto h-40 w-full border-none">
									<BarChart data={weekdayRows} margin={{ top: 8, bottom: 8, left: 8, right: 8 }}>
										<XAxis
											dataKey="label"
											tickLine={false}
											axisLine={false}
											className="text-xs"
										/>
										<YAxis domain={[0, 5]} hide />
										<ChartTooltip
											cursor={false}
											content={
												<ChartTooltipContent
													formatter={(value, _name, item) => {
														const count = (item.payload as { checkinCount: number }).checkinCount;
														if (!count) return "No check-ins";
														return `${value}/5 avg (${count} check-in${count === 1 ? "" : "s"})`;
													}}
												/>
											}
										/>
										<Bar dataKey="avgRating" fill="var(--color-avgRating)" radius={2} isAnimationActive={false} />
									</BarChart>
								</ChartContainer>
							</div>
						)}

						{hasTimeOfDay && (
							<div className="flex flex-col gap-2">
								<span className="text-xs font-medium text-muted-foreground">By time of day</span>
								<div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
									{TIME_OF_DAY_ORDER.map((bucket) => {
										const entry = timeOfDayByBucket.get(bucket);
										return (
											<div key={bucket} className="flex flex-col gap-1 border-2 border-border p-3">
												<span className="text-xs text-muted-foreground">{TIME_OF_DAY_LABELS[bucket]}</span>
												<span className="text-lg font-semibold tabular-nums">
													{entry ? `${entry.avgRating}/5` : "—"}
												</span>
											</div>
										);
									})}
								</div>
							</div>
						)}

						{payload.triggers.length > 0 && (
							<div className="flex flex-col gap-2">
								<span className="text-xs font-medium text-muted-foreground">Recurring triggers</span>
								<div className="flex flex-wrap gap-2">
									{payload.triggers.map((trigger) => (
										<Badge key={trigger.label} variant="outline">
											{trigger.label} &middot; {trigger.evidenceCount}x
										</Badge>
									))}
								</div>
							</div>
						)}

						{payload.goals.length > 0 && (
							<div className="flex flex-col gap-2">
								<span className="text-xs font-medium text-muted-foreground">Goals you&rsquo;ve mentioned</span>
								<ul className="flex flex-col gap-2">
									{payload.goals.map((goal) => (
										<li key={goal.label} className="flex items-center justify-between gap-4 text-sm">
											<span>{goal.label}</span>
											<Badge
												variant={goal.status === "achieved" ? "secondary" : "outline"}
												className={goal.status === "achieved" ? "bg-success/15 text-success" : undefined}
											>
												{goal.status}
											</Badge>
										</li>
									))}
								</ul>
							</div>
						)}
					</>
				)}
			</CardContent>
			<LearnLinksFooter slugs={INSIGHT_LEARN_SLUGS.patterns} />
		</Card>
	);
}
