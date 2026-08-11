"use client";

import Link from "next/link";
import {
	ArrowRight,
	CheckCircle2,
	MessageSquare,
	SmilePlus,
	TrendingUp,
} from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { BreadcrumbPortal } from "@repo/ui/components/breadcrumb-portal";
import { PageIntro } from "@repo/ui/components/page-intro";
import { Section } from "@repo/ui/components/section";
import { StatTile } from "@repo/ui/components/stat-tile";
import { TrendBadge, type StatTrend } from "@repo/ui/components/trend-badge";
import { CheckinsChart } from "@repo/ui/chat-cards/checkins-chart";
import { StatsPeriodSelector } from "@/src/components/stats-period-selector";
import { STATS_PERIOD_LABELS, type StatsPeriod } from "@/lib/stats-period";
import type { CheckinStreak, CheckinTrend, SavedGoal, SavedMoodCheckin, SessionsAnalysis } from "@repo/db/queries";

export interface InsightsDashboardProps {
	period: StatsPeriod;
	userFirstName: string;
	checkinTrend: CheckinTrend;
	checkinStreak: CheckinStreak;
	goals: SavedGoal[];
	totalSessions: number;
	recentCheckins: SavedMoodCheckin[];
	sessionsAnalysis: SessionsAnalysis;
	themesInsight: Record<string, unknown> | null;
	effectivenessInsight: Record<string, unknown> | null;
	patternsInsight: Record<string, unknown> | null;
}

const TREND_LABEL: Record<NonNullable<CheckinTrend["trend"]>, string> = {
	up: "Improving mood trajectory",
	down: "Higher stress period",
	steady: "Stable emotional baseline",
	new: "Building check-in history",
};

export function InsightsDashboard({
	period,
	userFirstName,
	checkinTrend,
	checkinStreak,
	goals,
	totalSessions,
	recentCheckins,
	sessionsAnalysis,
	themesInsight,
	effectivenessInsight,
	patternsInsight,
}: InsightsDashboardProps) {
	const activeGoals = goals.filter((g) => g.status !== "achieved");
	const completedGoalsCount = goals.filter((g) => g.status === "achieved").length;

	const statTrend: StatTrend | undefined =
		checkinTrend.trend === "new"
			? undefined
			: {
					direction: checkinTrend.trend === "up" ? "up" : checkinTrend.trend === "down" ? "down" : "flat",
					deltaPct: checkinTrend.delta !== null ? Math.round(checkinTrend.delta * 10) : null,
				};

	// Extract themes array safely if present from themesInsight
	const rawThemes =
		themesInsight && typeof themesInsight === "object" && "themes" in themesInsight
			? (themesInsight.themes as unknown[])
			: themesInsight && typeof themesInsight === "object" && "topics" in themesInsight
				? (themesInsight.topics as unknown[])
				: [];

	const themesList = rawThemes
		.filter((t): t is Record<string, unknown> => t !== null && typeof t === "object")
		.map((t) => ({
			title: String(t.title ?? t.name ?? "Theme"),
			description: typeof t.description === "string" ? t.description : undefined,
			frequency: typeof t.frequency === "string" ? t.frequency : undefined,
		}));

	// Extract technique effectiveness highlights if present
	const rawTechniques =
		effectivenessInsight && typeof effectivenessInsight === "object" && "topTechniques" in effectivenessInsight
			? (effectivenessInsight.topTechniques as unknown[])
			: [];

	const topRecommended = rawTechniques
		.filter((t): t is Record<string, unknown> => t !== null && typeof t === "object")
		.map((t) => ({
			name: String(t.name ?? t.title ?? "Technique"),
			school: typeof t.school === "string" ? t.school : undefined,
		}));

	// Extract triggers/patterns if present
	const rawPatterns =
		patternsInsight && typeof patternsInsight === "object" && "patterns" in patternsInsight
			? (patternsInsight.patterns as unknown[])
			: patternsInsight && typeof patternsInsight === "object" && "triggers" in patternsInsight
				? (patternsInsight.triggers as unknown[])
				: [];

	const patternsList = rawPatterns
		.filter((p): p is Record<string, unknown> => p !== null && typeof p === "object")
		.map((p) => ({
			title: String(p.title ?? p.trigger ?? "Pattern"),
			detail: String(p.detail ?? p.pattern ?? p.description ?? ""),
		}));

	return (
		<div className="mx-auto flex w-full max-w-6xl flex-col container px-4 pt-20 pb-24 sm:px-6">
			{/* Breadcrumb Trail */}
			<BreadcrumbPortal>
				<Breadcrumb>
					<BreadcrumbList>
						<BreadcrumbItem>
							<BreadcrumbLink
								render={<Link href="/" />}
								className="text-accent-foreground/70 hover:text-accent-foreground"
							>
								Home
							</BreadcrumbLink>
						</BreadcrumbItem>
						<BreadcrumbSeparator className="text-accent-foreground/50" />
						<BreadcrumbItem>
							<BreadcrumbPage className="text-accent-foreground">Insights</BreadcrumbPage>
						</BreadcrumbItem>
					</BreadcrumbList>
				</Breadcrumb>
			</BreadcrumbPortal>

			{/* Page Intro Header */}
			<PageIntro className="pt-0 px-0 pb-6">
				<PageIntro.Main className="max-w-none w-full">
					<PageIntro.Eyebrow>Personal</PageIntro.Eyebrow>
					<div className="flex w-full flex-wrap items-center justify-between gap-4">
						<PageIntro.Title>Insights &amp; Progress</PageIntro.Title>
						<PageIntro.Actions>
							<Button render={<Link href="/you?input=Log%20how%20I'm%20feeling" />} variant="secondary" size="sm" nativeButton={false}>
								<SmilePlus className="mr-1.5 size-4" /> Log check-in
							</Button>
							<Button render={<Link href="/you" />} size="sm" nativeButton={false}>
								<MessageSquare className="mr-1.5 size-4" /> Start conversation
							</Button>
						</PageIntro.Actions>
					</div>
					<PageIntro.Description className="max-w-prose">
						Mood trajectory, goals, technique usage, and key takeaways from your check-ins and sessions.
					</PageIntro.Description>
				</PageIntro.Main>
			</PageIntro>

			<div className="flex w-full flex-col gap-8">
				{/* Section 1: Overview Stat Tiles */}
				<Section>
					<Section.Heading>Overview</Section.Heading>
					<Section.Intro>
						Key engagement and emotional metrics over the past {STATS_PERIOD_LABELS[period]} benchmarked against the prior period.
					</Section.Intro>
					<Section.Content>
						<div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
							<StatTile
								label={`Average Mood (${STATS_PERIOD_LABELS[period]})`}
								value={checkinTrend.averageRating !== null ? checkinTrend.averageRating : "-"}
								format={{ minimumFractionDigits: 1, maximumFractionDigits: 1 }}
								trend={statTrend}
							/>
							<StatTile label="Longest Weekly Streak" value={checkinStreak.longest} />
							<StatTile
								label={`Check-ins Logged (${STATS_PERIOD_LABELS[period]})`}
								value={checkinTrend.checkinCount}
							/>
							<StatTile
								label="Practices Completed"
								value={totalSessions}
							/>
						</div>
					</Section.Content>
				</Section>

				{/* Section 2: Themes & Key Takeaways */}
				<Section>
					<Section.Heading>Themes &amp; Key Takeaways</Section.Heading>
					<Section.Intro>Synthesized emotional themes, triggers, and pattern insights.</Section.Intro>
					<Section.Action>
						<Button render={<Link href="/library/articles/themes-and-topics" />} variant="ghost" size="sm" nativeButton={false}>
							How insights work <ArrowRight className="ml-1 size-3" />
						</Button>
					</Section.Action>
					<Section.Content>
						{themesList.length > 0 ? (
							<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
								{themesList.map((t, idx) => (
									<div key={idx} className="flex flex-col gap-1 rounded-xl border border-border/60 p-4">
										<div className="flex items-center justify-between gap-2">
											<span className="text-sm font-semibold text-foreground">{t.title}</span>
											{t.frequency && <Badge variant="outline" className="text-[10px]">{t.frequency}</Badge>}
										</div>
										{t.description && (
											<p className="text-xs text-muted-foreground leading-relaxed">{t.description}</p>
										)}
									</div>
								))}
							</div>
						) : patternsList.length > 0 ? (
							<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
								{patternsList.map((p, idx) => (
									<div key={idx} className="flex flex-col gap-1 rounded-xl border border-border/60 p-4">
										<span className="text-sm font-semibold text-foreground">{p.title}</span>
										{p.detail && <p className="text-xs text-muted-foreground leading-relaxed">{p.detail}</p>}
									</div>
								))}
							</div>
						) : (
							<p className="text-sm text-muted-foreground">
								Themes and emotional patterns will synthesize as you log check-ins and complete chat sessions.
							</p>
						)}
					</Section.Content>
				</Section>

				{/* Section 3: Mood Trajectory Chart */}
				<Section>
					<Section.Heading>Mood Trajectory</Section.Heading>
					<Section.Intro>
						Daily check-in ratings over the past {checkinTrend.windowDays} days. {TREND_LABEL[checkinTrend.trend]}.
					</Section.Intro>
					{statTrend ? (
						<Section.Action>
							<div className="flex items-center gap-2">
								<span className="text-xs text-muted-foreground">Trend:</span>
								<TrendBadge trend={statTrend} />
							</div>
						</Section.Action>
					) : checkinTrend.delta !== null ? (
						<Section.Action>
							<Badge variant="secondary" className="gap-1 text-xs">
								{checkinTrend.delta > 0 ? (
									<TrendingUp className="size-3.5 text-emerald-500" />
								) : (
									<TrendingUp className="size-3.5 rotate-180 text-rose-500" />
								)}
								{checkinTrend.delta > 0 ? `+${checkinTrend.delta}` : checkinTrend.delta} vs prior period
							</Badge>
						</Section.Action>
					) : null}
					<Section.Content>
						{checkinTrend.points.length > 0 ? (
							<div className="flex flex-col gap-3">
								<CheckinsChart
									data={checkinTrend.points.map((p) => ({
										id: p.date,
										date: p.date,
										rating: p.avgRating,
										note: null,
									}))}
								/>
								<div className="flex items-center justify-between text-xs text-muted-foreground">
									<span>Scale: 1 (Lowest) to 10 (Highest)</span>
									<span className="flex items-center gap-1.5">
										Average: {checkinTrend.averageRating ?? "-"}
										{statTrend && <TrendBadge trend={statTrend} className="text-xs ml-1" />}
									</span>
								</div>
							</div>
						) : (
							<p className="text-sm text-muted-foreground">No check-in history recorded in this period.</p>
						)}
					</Section.Content>
				</Section>

				{/* Section 4: Active Goals */}
				<Section>
					<Section.Heading>Active Goals</Section.Heading>
					<Section.Intro>Personal milestones stated during guided sessions.</Section.Intro>
					{completedGoalsCount > 0 && (
						<Section.Action>
							<span className="text-xs text-muted-foreground">
								{completedGoalsCount} goal{completedGoalsCount === 1 ? "" : "s"} achieved
							</span>
						</Section.Action>
					)}
					<Section.Content>
						{goals.length > 0 ? (
							<div className="flex flex-col gap-3">
								{goals.map((goal) => (
									<div
										key={goal.id}
										className="flex items-center justify-between gap-4 rounded-xl border border-border/60 p-4"
									>
										<div className="flex items-center gap-3">
											<CheckCircle2
												className={`size-4 shrink-0 ${
													goal.status === "achieved" ? "text-emerald-500" : "text-muted-foreground/40"
												}`}
											/>
											<div className="flex flex-col gap-0.5">
												<span
													className={`text-sm font-medium ${
														goal.status === "achieved" ? "line-through text-muted-foreground" : "text-foreground"
													}`}
												>
													{goal.label}
												</span>
												<span className="text-xs text-muted-foreground capitalize">
													Status: {goal.status}
												</span>
											</div>
										</div>
										<span className="text-xs text-muted-foreground tabular-nums">
											{new Date(goal.createdAt).toLocaleDateString("en-US", {
												month: "short",
												day: "numeric",
											})}
										</span>
									</div>
								))}
							</div>
						) : (
							<p className="text-sm text-muted-foreground">No active goals logged yet.</p>
						)}
					</Section.Content>
				</Section>

				{/* Section 5: Therapeutic Techniques & Schools */}
				<Section>
					<Section.Heading>Therapeutic Techniques &amp; Schools</Section.Heading>
					<Section.Intro>Distribution of completed exercises across therapy schools.</Section.Intro>
					<Section.Action>
						<Button render={<Link href="/library/techniques" />} variant="ghost" size="sm" nativeButton={false}>
							Browse catalog <ArrowRight className="ml-1 size-3" />
						</Button>
					</Section.Action>
					<Section.Content>
						{sessionsAnalysis.schoolBreakdown.length > 0 ? (
							<div className="flex flex-col gap-4">
								{sessionsAnalysis.schoolBreakdown.map((s) => (
									<div key={s.school} className="flex flex-col gap-1.5">
										<div className="flex items-center justify-between text-sm">
											<span className="font-medium text-foreground">{s.school}</span>
											<span className="text-muted-foreground tabular-nums text-xs">
												{s.techniqueCount} session{s.techniqueCount === 1 ? "" : "s"} ({Math.round(s.share * 100)}%)
											</span>
										</div>
										<div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
											<div
												className="h-full bg-primary transition-all duration-300"
												style={{ width: `${Math.min(Math.max(s.share * 100, 4), 100)}%` }}
											/>
										</div>
									</div>
								))}
							</div>
						) : (
							<p className="text-sm text-muted-foreground">No technique usage recorded yet.</p>
						)}

						{topRecommended.length > 0 && (
							<div className="mt-4 pt-4 border-t border-border/40 flex items-center gap-3">
								<span className="text-xs font-medium text-muted-foreground">Recommended for you:</span>
								<div className="flex flex-wrap gap-1.5">
									{topRecommended.map((rec, i) => (
										<Badge key={i} variant="secondary" className="text-xs">
											{rec.name}
										</Badge>
									))}
								</div>
							</div>
						)}
					</Section.Content>
				</Section>
			</div>

			{/* Floating Bottom-Center Stats Period Selector (matching Admin layout) */}
			<div className="pointer-events-none fixed inset-x-0 bottom-6 z-40 flex justify-center">
				<div className="pointer-events-auto rounded-full bg-background shadow-lg border border-border/60">
					<StatsPeriodSelector value={period} />
				</div>
			</div>
		</div>
	);
}
