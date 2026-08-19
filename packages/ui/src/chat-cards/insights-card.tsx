"use client";

import { useState } from "react";
import type {
	EffectivenessInsight,
	InsightKind,
	OverviewInsight,
	PatternsInsight,
	ThemesInsight,
} from "@repo/ai/insights";
import NumberFlow from "@number-flow/react";
import { formatTagLabel } from "@repo/db/constants";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { StatTile, MiniStatTile } from "@repo/ui/components/stat-tile";
import {
	Popover,
	PopoverContent,
	PopoverDescription,
	PopoverTitle,
	PopoverTrigger,
} from "@repo/ui/shadcn/components/ui/popover";
import {
	Activity,
	AlertCircle,
	AlertTriangle,
	ArrowDownRight,
	ArrowUpRight,
	ChevronDown,
	ChevronUp,
	HelpCircle,
	ShieldCheck,
	Sparkles,
	TrendingDown,
	TrendingUp,
	Zap,
} from "lucide-react";
import { subDays } from "date-fns";
import { ChatCard, ChatCardPending, readToolOutput, shortDate, type ChatCardProps } from "./chat-card";

// Every kind (`overview`/`themes`/`effectiveness`/`patterns`) is still the
// one `insights_get` call — `data-tool` doesn't vary per body helper below.
const TOOL = "insights_get";
const COMPONENT = "InsightsCard";
import { TimeRangeSelect, type TimeRangeOption } from "./time-range-select";

/** Mirrors `insights_get`'s output (packages/ai/src/chat/tools.ts): one kind
 * per call, either an empty result or a cached payload. */
type InsightsGetOutput =
	| { kind: InsightKind; empty: true }
	| { kind: "overview"; empty: false; payload: OverviewInsight; stale?: boolean }
	| { kind: "themes"; empty: false; payload: ThemesInsight; stale?: boolean }
	| { kind: "effectiveness"; empty: false; payload: EffectivenessInsight; stale?: boolean }
	| { kind: "patterns"; empty: false; payload: PatternsInsight; stale?: boolean };

const RANGE_DAYS: Record<TimeRangeOption, number> = {
	"7d": 7,
	"14d": 14,
	"30d": 30,
	"90d": 90,
	"1y": 365,
};

const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function ThemesBody({
	payload,
	range,
	onRangeChange,
}: {
	payload: ThemesInsight;
	range: TimeRangeOption;
	onRangeChange: (r: TimeRangeOption) => void;
}) {
	const cutoff = subDays(new Date(), RANGE_DAYS[range] ?? 90);
	const filteredThemes = payload.themes.filter(
		(t) => !t.lastSeen || new Date(t.lastSeen) >= cutoff
	);

	if (filteredThemes.length === 0) {
		return (
			<ChatCard.Empty tool={TOOL} component={COMPONENT}>
				Not enough history yet for this time range.
			</ChatCard.Empty>
		);
	}
	const totalSessions = filteredThemes.reduce((sum, t) => sum + t.sessionCount, 0);

	return (
		<ChatCard.Body tool={TOOL} component={COMPONENT}>
			{/* 3 Column Grid: First 2 columns are StatTiles, 3rd column is Time Range Dropdown */}
			<div className="grid grid-cols-3 items-start gap-4 pb-2">
				<StatTile label="Active themes" value={filteredThemes.length} />
				<StatTile label="Sessions tracked" value={totalSessions} />
				<div className="flex justify-end pt-1">
					<TimeRangeSelect value={range} onChange={onRangeChange} />
				</div>
			</div>
			<div className="flex flex-col gap-2.5 pt-1">
				{filteredThemes.map((theme) => (
					<div key={theme.label} className="flex flex-col gap-1 py-1.5">
						<div className="flex items-center justify-between gap-2">
							<span className="font-medium text-foreground text-xs sm:text-sm">{theme.label}</span>
							<Badge variant="outline" className="text-[10px] py-0 px-2 text-muted-foreground border-border/50">
								<NumberFlow value={theme.sessionCount} /> sessions
							</Badge>
						</div>
						<p className="text-xs text-muted-foreground leading-relaxed">{theme.description}</p>
						{theme.lastSeen && (
							<span className="text-[10px] text-muted-foreground/70 pt-0.5">
								Active {shortDate(theme.firstSeen)} – {shortDate(theme.lastSeen)}
							</span>
						)}
					</div>
				))}
			</div>
		</ChatCard.Body>
	);
}

function EffectivenessBody({
	payload,
	range,
	onRangeChange,
}: {
	payload: EffectivenessInsight;
	range: TimeRangeOption;
	onRangeChange: (r: TimeRangeOption) => void;
}) {
	if (payload.techniques.length === 0) {
		return (
			<ChatCard.Empty tool={TOOL} component={COMPONENT}>
				Not enough technique history yet to compare.
			</ChatCard.Empty>
		);
	}
	const totalPractices = payload.techniques.reduce((sum, t) => sum + t.usageCount, 0);

	return (
		<ChatCard.Body tool={TOOL} component={COMPONENT}>
			{/* 3 Column Grid: First 2 columns are StatTiles, 3rd column is Time Range Dropdown */}
			<div className="grid grid-cols-3 items-start gap-4 pb-2">
				<StatTile label="Techniques tracked" value={payload.techniques.length} />
				<StatTile label="Total practices" value={totalPractices} />
				<div className="flex justify-end pt-1">
					<TimeRangeSelect value={range} onChange={onRangeChange} />
				</div>
			</div>
			<div className="flex flex-col gap-2.5 pt-1">
				{payload.techniques.map((technique) => {
					const isPositive = technique.delta !== null && technique.delta > 0;
					const isNegative = technique.delta !== null && technique.delta < 0;

					return (
						<div
							key={technique.slug}
							className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-1.5"
						>
							<div className="flex flex-col gap-0.5">
								<span className="font-medium text-foreground text-xs sm:text-sm">{technique.name}</span>
								<span className="text-[11px] text-muted-foreground">
									Practiced <NumberFlow value={technique.usageCount} /> time{technique.usageCount === 1 ? "" : "s"}
									{technique.school ? ` · ${technique.school}` : ""}
								</span>
							</div>

							<div className="flex items-center gap-2 shrink-0">
								{technique.delta === null ? (
									<Badge variant="outline" className="text-[10px] font-normal text-muted-foreground border-border/50 py-0.5 px-2">
										Not enough data
									</Badge>
								) : (
									<Badge
										variant="outline"
										className={`gap-1 text-xs font-semibold tabular-nums py-0.5 px-2 ${
											isPositive
												? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
												: isNegative
													? "bg-destructive/10 text-destructive border-destructive/30"
													: "bg-muted text-muted-foreground border-border/50"
										}`}
									>
										{isPositive && <TrendingUp className="size-3 shrink-0" />}
										{isNegative && <TrendingDown className="size-3 shrink-0" />}
										{isPositive ? "+" : ""}
										<NumberFlow value={technique.delta} format={{ minimumFractionDigits: 1, maximumFractionDigits: 1 }} /> mood boost
									</Badge>
								)}
								{technique.lowConfidence && (
									<span className="text-[10px] text-muted-foreground italic">low conf</span>
								)}
							</div>
						</div>
					);
				})}
			</div>
		</ChatCard.Body>
	);
}

function PatternsBody({
	payload,
	range,
	onRangeChange,
}: {
	payload: PatternsInsight;
	range: TimeRangeOption;
	onRangeChange: (r: TimeRangeOption) => void;
}) {
	const bestDay = [...payload.weekday].sort((a, b) => b.avgRating - a.avgRating)[0];
	const hasAnything =
		payload.weekday.length > 0 ||
		payload.triggers.length > 0 ||
		payload.tagCorrelations.length > 0 ||
		payload.earlyWarning?.active === true;

	if (!hasAnything) {
		return (
			<ChatCard.Empty tool={TOOL} component={COMPONENT}>
				Not enough check-ins yet to see a pattern.
			</ChatCard.Empty>
		);
	}

	return (
		<ChatCard.Body tool={TOOL} component={COMPONENT}>
			{/* 3 Column Grid: First 2 columns are StatTiles, 3rd column is Help Popover + Time Range Dropdown */}
			<div className="grid grid-cols-3 items-start gap-4 pb-2">
				<StatTile
					label={bestDay ? `Best Day (${WEEKDAY_NAMES[bestDay.weekday]})` : "Best Day"}
					value={bestDay ? bestDay.avgRating : "—"}
					format={{ minimumFractionDigits: 1, maximumFractionDigits: 1 }}
				/>
				<StatTile label="Triggers Identified" value={payload.triggers.length} />
				<div className="flex items-center justify-end gap-1.5 pt-1">
					<Popover>
						<PopoverTrigger
							className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
							aria-label="About pattern insights"
						>
							<HelpCircle className="size-3.5" />
						</PopoverTrigger>
						<PopoverContent className="w-72 p-3 space-y-1 text-xs">
							<PopoverTitle className="text-xs font-semibold">Understanding Pattern Insights</PopoverTitle>
							<PopoverDescription className="text-[11px] text-muted-foreground leading-relaxed">
								Pattern insights analyze check-ins to highlight weekday mood trends, recurring stressors, and how specific tags correlate with your overall mood. Use these to spot habits that impact your well-being.
							</PopoverDescription>
						</PopoverContent>
					</Popover>
					<TimeRangeSelect value={range} onChange={onRangeChange} />
				</div>
			</div>

			{/* Early Warning Banner */}
			{payload.earlyWarning?.active && (
				<div className="my-3">
				
						<p className="text-lg font-light text-balance leading-relaxed text-destructive">
							{payload.earlyWarning.message}
						</p>

				</div>
			)}

			{/* Weekday Mood Averages Grid using MiniStatTile */}
			{payload.weekday.length > 0 && (
				<div className="py-2">
					<div className="grid grid-cols-7 gap-2">
						{[0, 1, 2, 3, 4, 5, 6].map((dayIdx) => {
							const dayData = payload.weekday.find((w) => w.weekday === dayIdx);
							const isBest = bestDay && bestDay.weekday === dayIdx && dayData;

							return (
								<MiniStatTile
									key={dayIdx}
									label={WEEKDAY_NAMES[dayIdx]?.slice(0, 3) ?? ""}
									value={dayData ? dayData.avgRating : "—"}
									format={{ minimumFractionDigits: 1, maximumFractionDigits: 1 }}
								/>
							);
						})}
					</div>
				</div>
			)}

			{/* Explanatory Sections for Triggers & Tag Mood Correlations (no raw cryptic badges) */}
			{(payload.triggers.length > 0 || payload.tagCorrelations.length > 0) && (
				<div className="space-y-4 pt-3">
					{/* Explanatory Trigger Rows */}
					{payload.triggers.length > 0 && (
						<div className="space-y-2">
							<div className="flex items-center justify-between">
								<div className="flex items-center gap-1.5">
									<AlertCircle className="size-3.5 text-amber-500 shrink-0" />
									<span className="text-xs font-semibold text-foreground">Recurring Triggers</span>
								</div>
								<span className="text-[10px] text-muted-foreground">Factors linked to stress</span>
							</div>

							<div className="space-y-1.5">
								{payload.triggers.map((trigger) => (
									<div
										key={trigger.label}
										className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-amber-500/20 bg-amber-500/5"
									>
										<div className="flex flex-col gap-0.5">
											<span className="text-xs font-medium text-foreground">{trigger.label}</span>
											<span className="text-[10px] text-muted-foreground">
												Identified in <NumberFlow value={trigger.evidenceCount ?? 1} /> check-in{trigger.evidenceCount === 1 ? "" : "s"}
											</span>
										</div>
										<Badge variant="outline" className="text-[10px] font-normal bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30">
											Active Stressor
										</Badge>
									</div>
								))}
							</div>
						</div>
					)}

					{/* Explanatory Tag Mood Impact Rows */}
					{payload.tagCorrelations.length > 0 && (
						<div className="space-y-2">
							<div className="flex items-center justify-between">
								<span className="text-xs font-semibold text-foreground">Tag Mood Impact</span>
								<span className="text-[10px] text-muted-foreground">Avg mood score when tagged</span>
							</div>

							<div className="space-y-1.5">
								{payload.tagCorrelations.map((correlation) => {
									const isLow = correlation.avgRating < 5;
									const isHigh = correlation.avgRating >= 7;

									return (
										<div
											key={correlation.tag}
											className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-border/30 bg-background"
										>
											<div className="flex flex-col gap-0.5">
												<span className="text-xs font-medium text-foreground">{formatTagLabel(correlation.tag)}</span>
												<span className="text-[10px] text-muted-foreground">
													{isLow
														? "Associated with lower mood ratings"
														: isHigh
															? "Associated with higher mood ratings"
															: "Neutral mood association"}
												</span>
											</div>

											<Badge
												variant="outline"
												className={`text-xs font-semibold tabular-nums py-0.5 px-2.5 ${
													isLow
														? "bg-destructive/10 text-destructive border-destructive/30"
														: isHigh
															? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
															: "bg-muted text-muted-foreground border-border/50"
												}`}
											>
												<NumberFlow
													value={correlation.avgRating}
													format={{ minimumFractionDigits: 1, maximumFractionDigits: 1 }}
												/> / 10 avg
											</Badge>
										</div>
									);
								})}
							</div>
						</div>
					)}
				</div>
			)}
		</ChatCard.Body>
	);
}

function OverviewBody({
	payload,
	range,
	onRangeChange,
}: {
	payload: OverviewInsight;
	range: TimeRangeOption;
	onRangeChange: (r: TimeRangeOption) => void;
}) {
	const [expanded, setExpanded] = useState(true);

	const toneStyles =
		payload.tone === "improving"
			? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
			: payload.tone === "strained"
				? "bg-destructive/10 text-destructive border-destructive/30"
				: payload.tone === "vulnerable"
					? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30"
					: "bg-primary/10 text-primary border-primary/30";

	return (
		<ChatCard.Body tool={TOOL} component={COMPONENT}>
			<div className="space-y-4">
				{/* Header Bar */}
				<div className="flex items-center justify-between gap-2 border-b border-border/40 pb-3">
					<div className="flex items-center gap-2">
						<Badge variant="outline" className={`text-[10px] uppercase font-bold tracking-wider py-0.5 px-2 ${toneStyles}`}>
							{payload.statusLabel}
						</Badge>
					</div>
					<TimeRangeSelect value={range} onChange={onRangeChange} />
				</div>

				{/* Primary Touch: Answer to "How am I doing?" */}
				<div className="p-4 rounded-xl border border-primary/20 bg-gradient-to-br from-primary/5 via-background to-background space-y-2">
					<div className="flex items-center gap-2">
						<Sparkles className="size-4 text-primary shrink-0" />
						<span className="text-xs font-bold uppercase tracking-wider text-primary">How am I doing?</span>
					</div>
					<p className="text-sm sm:text-base font-medium text-foreground leading-relaxed">
						{payload.headline}
					</p>
				</div>

				{/* Secondary Touch: Progressive disclosure to "Why am I doing like this?" */}
				{payload.whyDrivers.length > 0 && (
					<div className="space-y-2.5 pt-1">
						<button
							type="button"
							onClick={() => setExpanded(!expanded)}
							className="w-full flex items-center justify-between text-xs font-semibold text-foreground py-1 group hover:text-primary transition-colors"
						>
							<div className="flex items-center gap-1.5">
								<Activity className="size-3.5 text-muted-foreground group-hover:text-primary transition-colors" />
								<span>Why am I doing like this?</span>
							</div>
							{expanded ? <ChevronUp className="size-3.5 text-muted-foreground" /> : <ChevronDown className="size-3.5 text-muted-foreground" />}
						</button>

						{expanded && (
							<div className="grid gap-2 animate-in fade-in-0 duration-200">
								{payload.whyDrivers.map((driver) => {
									const driverStyle =
										driver.kind === "stressor"
											? "border-amber-500/20 bg-amber-500/5 text-amber-700 dark:text-amber-400"
											: driver.kind === "stabilizer"
												? "border-emerald-500/20 bg-emerald-500/5 text-emerald-700 dark:text-emerald-400"
												: driver.kind === "rhythm"
													? "border-blue-500/20 bg-blue-500/5 text-blue-700 dark:text-blue-400"
													: "border-border/40 bg-muted/30 text-foreground";

									return (
										<div
											key={driver.title}
											className="p-3 rounded-lg border border-border/40 bg-background/50 flex flex-col gap-1 hover:border-border/80 transition-colors"
										>
											<div className="flex items-center justify-between gap-2">
												<span className="text-xs font-medium text-foreground">{driver.title}</span>
												{driver.badgeText && (
													<Badge variant="outline" className={`text-[10px] font-normal py-0 px-2 border ${driverStyle}`}>
														{driver.badgeText}
													</Badge>
												)}
											</div>
											<p className="text-xs text-muted-foreground leading-relaxed">{driver.description}</p>
											{driver.source && (
												<span className="text-[10px] text-muted-foreground/80 pt-1 border-t border-border/30">
													Source: {driver.source}
												</span>
											)}
										</div>
									);
								})}
							</div>
						)}
					</div>
				)}

				{payload.keyTakeaway && (
					<div className="p-3 rounded-lg bg-muted/40 border border-border/30 flex items-start gap-2">
						<Zap className="size-3.5 text-primary shrink-0 mt-0.5" />
						<p className="text-xs text-muted-foreground leading-relaxed">{payload.keyTakeaway}</p>
					</div>
				)}
			</div>
		</ChatCard.Body>
	);
}

/** Renders `insights_get` — features 3-column header grid (StatTiles + Time Range Dropdown) without eyebrows.
 */
export function InsightsCard({ part, mode = "panel" }: ChatCardProps) {
	const { pending, failed, output } = readToolOutput<InsightsGetOutput>(part);
	const [range, setRange] = useState<TimeRangeOption>("90d");

	if (failed) return null;
	if (pending) return <ChatCardPending label="Looking at your insights…" tool={TOOL} component={COMPONENT} />;
	if (!output) return null;

	const content = output.empty ? (
		<ChatCard.Empty tool={TOOL} component={COMPONENT}>
			Not enough history yet for this one.
		</ChatCard.Empty>
	) : output.kind === "overview" ? (
		<OverviewBody payload={output.payload} range={range} onRangeChange={setRange} />
	) : output.kind === "themes" ? (
		<ThemesBody payload={output.payload} range={range} onRangeChange={setRange} />
	) : output.kind === "effectiveness" ? (
		<EffectivenessBody payload={output.payload} range={range} onRangeChange={setRange} />
	) : (
		<PatternsBody payload={output.payload} range={range} onRangeChange={setRange} />
	);

	if (mode === "content") return content;
	return <ChatCard tool={TOOL} component={COMPONENT}>{content}</ChatCard>;
}

