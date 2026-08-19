"use client";

import { useState } from "react";
import { subDays, eachDayOfInterval, format, startOfDay } from "date-fns";
import NumberFlow from "@number-flow/react";
import { formatTagLabel, MAX_MOOD_RATING, MIN_MOOD_RATING } from "@repo/db/constants";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
} from "@repo/ui/shadcn/components/ui/dialog";
import { StatTile } from "@repo/ui/components/stat-tile";
import { Card } from "@repo/ui/shadcn/components/ui/card";
import { Calendar, ExternalLink, Frown, Meh, Smile, Tag } from "lucide-react";
import Link from "next/link";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
	ChatCard,
	ChatCardPending,
	readToolOutput,
	shortDate,
	toolNameFromPart,
	type ChatCardProps,
} from "./chat-card";
import { TimeRangeSelect, type TimeRangeOption } from "./time-range-select";

export type CheckinRow = {
	id: string;
	rating: number;
	note: string | null;
	tags: string[];
	createdAt: string;
	url?: string;
};

export type TrendPoint = { date: string; avgRating: number; checkinCount: number };

export type CheckinsCombinedOutput = {
	checkins?: CheckinRow[];
	points?: TrendPoint[];
	windowDays?: number;
	checkinCount?: number;
	averageRating?: number | null;
	delta?: number | null;
	trend?: "up" | "down" | "steady" | "new";
};

const RANGE_DAYS: Record<TimeRangeOption, number> = {
	"7d": 7,
	"14d": 14,
	"30d": 30,
	"90d": 90,
	"1y": 365,
};

type ChartBarPoint = {
	id: string;
	createdAt: string;
	rating: number | null;
	hasData: boolean;
	checkin: CheckinRow | null;
};

function getRatingBadge(rating: number) {
	if (rating >= 7) {
		return {
			colorClass: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
			icon: <Smile className="size-4 shrink-0 text-emerald-500" />,
			label: "Positive",
		};
	}
	if (rating >= 5) {
		return {
			colorClass: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30",
			icon: <Meh className="size-4 shrink-0 text-amber-500" />,
			label: "Neutral",
		};
	}
	return {
		colorClass: "bg-destructive/10 text-destructive border-destructive/30",
		icon: <Frown className="size-4 shrink-0 text-destructive" />,
		label: "Low",
	};
}

/** Generates a continuous daily time series for the selected time range window, including empty days. */
function buildContinuousTimeChartData(
	checkins: CheckinRow[],
	points: TrendPoint[],
	range: TimeRangeOption
): ChartBarPoint[] {
	const daysCount = RANGE_DAYS[range] ?? 90;
	const today = startOfDay(new Date());
	const startDate = subDays(today, daysCount - 1);

	const dayList = eachDayOfInterval({ start: startDate, end: today });

	// Index checkins by YYYY-MM-DD
	const checkinMap = new Map<string, CheckinRow>();
	for (const item of checkins) {
		const dayKey = format(new Date(item.createdAt), "yyyy-MM-dd");
		if (!checkinMap.has(dayKey)) {
			checkinMap.set(dayKey, item);
		}
	}

	// Index trend points by YYYY-MM-DD
	const pointMap = new Map<string, TrendPoint>();
	for (const pt of points) {
		const dayKey = format(new Date(pt.date), "yyyy-MM-dd");
		if (!pointMap.has(dayKey)) {
			pointMap.set(dayKey, pt);
		}
	}

	return dayList.map((day) => {
		const dayKey = format(day, "yyyy-MM-dd");
		const checkin = checkinMap.get(dayKey);
		const point = pointMap.get(dayKey);

		if (checkin) {
			return {
				id: dayKey,
				createdAt: day.toISOString(),
				rating: checkin.rating,
				hasData: true,
				checkin,
			};
		}
		if (point) {
			return {
				id: dayKey,
				createdAt: day.toISOString(),
				rating: point.avgRating,
				hasData: true,
				checkin: {
					id: point.date,
					rating: point.avgRating,
					note: null,
					tags: [],
					createdAt: point.date,
				},
			};
		}

		return {
			id: dayKey,
			createdAt: day.toISOString(),
			rating: null,
			hasData: false,
			checkin: null,
		};
	});
}

/** Unified Check-in Card combining trend stats & continuous daily time series bar graph.
 * Time axis accurately reflects the selected time range dropdown (7d, 14d, 30d, 90d, 1y), showing empty days too.
 */
export function CheckinsListCard({ part, mode = "panel" }: ChatCardProps) {
	const { pending, failed, output } = readToolOutput<CheckinsCombinedOutput>(part);
	const [range, setRange] = useState<TimeRangeOption>("90d");
	const [selectedCheckin, setSelectedCheckin] = useState<CheckinRow | null>(null);
	// Doubles as `tool-checkins_trend`'s card (see `./checkins-trend-card.tsx`'s
	// alias) — `data-tool` reflects whichever call actually rendered this.
	const tool = toolNameFromPart(part);
	const component = "CheckinsListCard";

	if (failed) return null;
	if (pending) return <ChatCardPending label="Checking your check-ins…" tool={tool} component={component} />;

	const checkinsList: CheckinRow[] = output?.checkins ?? [];
	const pointsList: TrendPoint[] = output?.points ?? [];

	// Build continuous daily timeline for the selected time range (including empty days)
	const chartItems = buildContinuousTimeChartData(checkinsList, pointsList, range);
	const itemsWithData = chartItems.filter((item) => item.hasData && item.rating !== null);

	const totalCheckinsCount = itemsWithData.length;

	const calculatedAvg = itemsWithData.length > 0
		? itemsWithData.reduce((acc, curr) => acc + (curr.rating ?? 0), 0) / itemsWithData.length
		: null;
	const avgRating = calculatedAvg ?? output?.averageRating ?? null;
	const delta = output?.delta ?? null;

	const content = (
		<ChatCard.Body tool={tool} component={component}>
			{/* 3 Column Grid: First 2 columns are StatTiles, 3rd column is Time Range Dropdown */}
			<div className="grid grid-cols-3 items-start gap-4 pb-2">
				<StatTile
					label="Average Rating"
					value={avgRating ?? "—"}
					format={{ minimumFractionDigits: 1, maximumFractionDigits: 1 }}
					trend={
						output?.trend
							? {
									direction: output.trend === "up" ? "up" : output.trend === "down" ? "down" : "flat",
									deltaPct: delta ? Math.round(delta * 10) : null,
							  }
							: undefined
					}
				/>
				<StatTile
					label="Check-ins Logged"
					value={totalCheckinsCount}
				/>
				<div className="flex justify-end pt-1">
					<TimeRangeSelect value={range} onChange={setRange} />
				</div>
			</div>

			{/* Interactive Score vs. Time Bar Chart (empty days included in timeline) */}
			<div className="pt-3 pb-1">
				<div className="h-52 w-full relative">
					<ResponsiveContainer width="100%" height="100%">
						<BarChart
							data={chartItems}
							margin={{ top: 12, right: 12, left: -24, bottom: 0 }}
						>
							<XAxis
								dataKey="createdAt"
								tickFormatter={(val) => format(new Date(val), "MMM d")}
								tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
								axisLine={false}
								tickLine={false}
							/>
							<YAxis
								domain={[MIN_MOOD_RATING, MAX_MOOD_RATING]}
								ticks={[1, 3, 5, 7, 10]}
								tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
								axisLine={false}
								tickLine={false}
							/>
							<Tooltip
								content={({ active, payload }) => {
									if (!active || !payload || !payload[0] || !payload[0].payload) return null;
									const point = payload[0].payload as ChartBarPoint;
									if (!point.hasData || !point.checkin || point.rating === null) return null;

									return (
										<Card className="min-w-44 gap-2 p-3 z-50">
											<StatTile
												label={shortDate(point.createdAt)}
												value={point.rating}
												format={{ minimumFractionDigits: 1, maximumFractionDigits: 1 }}
											/>
											<Button
												variant="secondary"
												size="sm"
												className="w-full text-xs h-7"
												onClick={() => setSelectedCheckin(point.checkin)}
											>
												View details
											</Button>
										</Card>
									);
								}}
							/>
							<Bar
								dataKey="rating"
								fill="var(--chart-1, #000000)"
								radius={[4, 4, 0, 0]}
								className="cursor-pointer transition-opacity hover:opacity-80"
								onClick={(entry) => {
									const pt = entry?.payload as ChartBarPoint | undefined;
									if (pt?.hasData && pt?.checkin) {
										setSelectedCheckin(pt.checkin);
									}
								}}
							/>
						</BarChart>
					</ResponsiveContainer>
				</div>
			</div>

			{/* Detail View Dialog Modal (Mobile & Desktop) */}
			<Dialog open={!!selectedCheckin} onOpenChange={(open) => !open && setSelectedCheckin(null)}>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle className="flex items-center gap-2 text-base">
							<Calendar className="size-4 text-muted-foreground" />
							Check-in Detail · {selectedCheckin ? shortDate(selectedCheckin.createdAt) : ""}
						</DialogTitle>
					</DialogHeader>

					{selectedCheckin && (
						<div className="space-y-4 pt-2">
							{/* Score Badge */}
							<div className="flex items-center justify-between p-3 rounded-lg border border-border/30 bg-muted/20">
								<span className="text-xs text-muted-foreground font-medium">Rating Score</span>
								<Badge variant="outline" className={`gap-1.5 font-semibold text-sm py-1 px-3 ${getRatingBadge(selectedCheckin.rating).colorClass}`}>
									{getRatingBadge(selectedCheckin.rating).icon}
									<NumberFlow value={selectedCheckin.rating} format={{ minimumFractionDigits: 1, maximumFractionDigits: 1 }} /> / {MAX_MOOD_RATING}
								</Badge>
							</div>

							{/* Note */}
							<div className="space-y-1">
								<span className="text-xs font-medium text-muted-foreground">Notes</span>
								{selectedCheckin.note ? (
									<p className="text-sm text-foreground leading-relaxed p-3 rounded-lg border border-border/30 bg-background">
										"{selectedCheckin.note}"
									</p>
								) : (
									<p className="text-xs text-muted-foreground italic p-3 rounded-lg border border-border/30 bg-background">
										No note recorded for this check-in.
									</p>
								)}
							</div>

							{/* Tags */}
							{selectedCheckin.tags && selectedCheckin.tags.length > 0 && (
								<div className="space-y-1.5">
									<span className="text-xs font-medium text-muted-foreground flex items-center gap-1">
										<Tag className="size-3" />
										Tags
									</span>
									<div className="flex flex-wrap items-center gap-1.5">
										{selectedCheckin.tags.map((tag) => (
											<Badge
												key={tag}
												variant="outline"
												className="text-xs py-0.5 px-2 text-foreground border-border/50"
											>
												{formatTagLabel(tag)}
											</Badge>
										))}
									</div>
								</div>
							)}

							{/* Optional Session Link */}
							{selectedCheckin.url && (
								<div className="pt-2 flex justify-end">
									<Button
										variant="outline"
										size="sm"
										render={<Link href={selectedCheckin.url} />}
										nativeButton={false}
									>
										<ExternalLink className="size-3.5 mr-1" />
										View chat session
									</Button>
								</div>
							)}
						</div>
					)}
				</DialogContent>
			</Dialog>
		</ChatCard.Body>
	);

	if (mode === "content") return content;
	return <ChatCard tool={tool} component={component}>{content}</ChatCard>;
}

/** Export CheckinsTrendCard pointing to the exact same unified card component so both tool calls render identically */
export const CheckinsTrendCard = CheckinsListCard;
