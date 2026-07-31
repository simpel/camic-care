import { APP_NAME } from "@/lib/app-name";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { getInsight } from "@repo/ai/insights";
import { getEntitlements } from "@repo/billing";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { Heading } from "@repo/ui/components/heading";
import { PageHeader } from "@repo/ui/components/page-header";
import { WordMark } from "@repo/ui/components/word-mark";
import { HeaderNav } from "../../../src/components/header-nav";
import { auth } from "@/lib/auth";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { PAID_PLAN_NAME } from "@/lib/pricing";
import { relativeTime } from "@/lib/relative-time";
import { EffectivenessCard } from "../../../src/features/you/insights/effectiveness-card";
import { LockedInsightCard } from "../../../src/features/you/insights/locked-insight-card";
import { UpgradeButton } from "../../../src/components/upgrade-button";
import { PatternsCard } from "../../../src/features/you/insights/patterns-card";
import { ThemesCard } from "../../../src/features/you/insights/themes-card";
import { UsageChart } from "../../../src/features/you/usage-chart";

const RECENT_COUNT = 5;
const CHART_DAYS = 30;

export const metadata: Metadata = {
	title: "Insights",
};

const WINDOW_DAYS = 90;

export default async function InsightsPage() {
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	if (!session) {
		redirect(signInUrl(h.get(PATHNAME_HEADER)));
	}
	const user = session.user;

	const entitlements = await getEntitlements(user.id);

	return (
		<div className="flex flex-col">
			<PageHeader>
				<PageHeader.Breadcrumb>
					<PageHeader.Brand>
						<Link href="/you"><WordMark>{APP_NAME}</WordMark></Link>
					</PageHeader.Brand>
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
								<BreadcrumbLink
									render={<Link href="/you" />}
									className="text-accent-foreground/70 hover:text-accent-foreground"
								>
									You
								</BreadcrumbLink>
							</BreadcrumbItem>
							<BreadcrumbSeparator className="text-accent-foreground/50" />
							<BreadcrumbItem>
								<BreadcrumbPage className="text-accent-foreground">Insights</BreadcrumbPage>
							</BreadcrumbItem>
						</BreadcrumbList>
					</Breadcrumb>
					<PageHeader.BreadcrumbActions>
						<HeaderNav loggedIn />
					</PageHeader.BreadcrumbActions>
				</PageHeader.Breadcrumb>

				<PageHeader.Body>
					<PageHeader.Main>
						<PageHeader.Eyebrow>{PAID_PLAN_NAME}</PageHeader.Eyebrow>
						<PageHeader.Title>Insights</PageHeader.Title>
						<PageHeader.Description>
							{entitlements.paid
								? "Recurring themes, which techniques actually help, and patterns in how you're feeling over time — computed from your saved sessions and mood check-ins."
								: `Themes, technique effectiveness, and mood patterns, computed by AI from your sessions and check-ins — part of the ${PAID_PLAN_NAME} plan.`}
						</PageHeader.Description>
					</PageHeader.Main>
				</PageHeader.Body>
			</PageHeader>

			<div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 py-16">
				{entitlements.paid ? (
					<PaidInsights userId={user.id} />
				) : (
					<LockedInsights />
				)}
			</div>
		</div>
	);
}

async function PaidInsights({ userId }: { userId: string }) {
	const [themes, effectiveness, patterns] = await Promise.all([
		getInsight(userId, "themes", WINDOW_DAYS),
		getInsight(userId, "effectiveness", WINDOW_DAYS),
		getInsight(userId, "patterns", WINDOW_DAYS),
	]);

	return (
		<>
			<div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
				<ThemesCard result={themes} />
				<EffectivenessCard result={effectiveness} />
				<PatternsCard result={patterns} />
			</div>
			<ActivitySection userId={userId} />
		</>
	);
}

/** Technique-usage chart + recent-techniques list — the two bits of the old
 * standalone /dashboard home that weren't already covered by the insight
 * cards above (mood over time is covered by ThemesCard's moodSeries). */
async function ActivitySection({ userId }: { userId: string }) {
	const profileId = await resolveProfileId(userId);
	const usages = await prisma.techniqueUsage.findMany({
		where: { profileId },
		include: { technique: { include: { category: true, school: true } } },
		orderBy: { createdAt: "desc" },
	});

	if (usages.length === 0) return null;

	const now = Date.now();
	const countsByDay = new Map<string, Map<string, number>>();
	for (const usage of usages) {
		const key = usage.createdAt.toISOString().slice(0, 10);
		const byTechnique = countsByDay.get(key) ?? new Map<string, number>();
		byTechnique.set(usage.technique.name, (byTechnique.get(usage.technique.name) ?? 0) + 1);
		countsByDay.set(key, byTechnique);
	}
	const chartData = Array.from({ length: CHART_DAYS }, (_, i) => {
		const date = new Date(now - (CHART_DAYS - 1 - i) * 24 * 60 * 60 * 1000);
		const key = date.toISOString().slice(0, 10);
		const byTechnique = countsByDay.get(key);
		const techniques = byTechnique
			? [...byTechnique.entries()].map(([name, count]) => ({ name, count }))
			: [];
		const calls = techniques.reduce((sum, t) => sum + t.count, 0);
		return { date: key, calls, techniques };
	});

	const recent = usages.slice(0, RECENT_COUNT);

	return (
		<div className="flex flex-col gap-16">
			<section className="flex flex-col gap-6">
				<Heading>Technique usage</Heading>
				<UsageChart data={chartData} />
			</section>

			<section className="flex flex-col gap-6">
				<Heading>Recent techniques</Heading>
				<div className="flex flex-col gap-5">
					{recent.map((usage) => (
						<Link
							key={usage.id}
							href={`/techniques/${usage.technique.slug}`}
							className="group flex items-baseline justify-between gap-4"
						>
							<div className="flex flex-col gap-1">
								<span className="font-heading text-xs font-normal text-muted-foreground">
									{usage.technique.category.name}
								</span>
								<span className="text-base font-medium group-hover:underline">
									{usage.technique.name}
								</span>
							</div>
							<span className="shrink-0 text-sm text-muted-foreground">
								{relativeTime(usage.createdAt)}
							</span>
						</Link>
					))}
				</div>
			</section>
		</div>
	);
}

// Deliberately does not call getInsight (or anything that could reach an
// LLM) for a free user — the locked state is a static preview plus a CTA.
function LockedInsights() {
	return (
		<>
			<section className="flex flex-col gap-4 border-2 border-primary bg-primary/5 p-6 shadow-md sm:p-8">
				<div className="flex flex-col gap-1">
					<Heading>Unlock deep insights</Heading>
					<p className="max-w-2xl text-muted-foreground text-balance">
						{PAID_PLAN_NAME} unlocks recurring themes with an emotional-trajectory
						chart, which techniques line up with a better mood afterward, and weekday/time-of-day
						patterns with recurring triggers and goals.
					</p>
				</div>
				<UpgradeButton returnPath="/you/insights" className="self-start" />
			</section>

			<div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
				<LockedInsightCard
					title="Themes & emotional trajectory"
					description="Recurring themes from your sessions, plotted against a weekly tone score."
					preview={<LockedThemesPreview />}
					returnPath="/you/insights"
				/>
				<LockedInsightCard
					title="Technique effectiveness"
					description="Which techniques line up with a better mood in the 48 hours after."
					preview={<LockedEffectivenessPreview />}
					returnPath="/you/insights"
				/>
				<LockedInsightCard
					title="Patterns, triggers & goals"
					description="Weekday/time-of-day mood patterns, plus recurring triggers and goals."
					preview={<LockedPatternsPreview />}
					returnPath="/you/insights"
				/>
			</div>
		</>
	);
}

function LockedThemesPreview() {
	return (
		<div className="flex flex-col gap-4">
			<div className="h-32 w-full bg-muted" />
			<div className="flex flex-col gap-2">
				<div className="h-3 w-2/3 bg-muted" />
				<div className="h-3 w-full bg-muted" />
			</div>
		</div>
	);
}

function LockedEffectivenessPreview() {
	return (
		<div className="flex flex-col gap-3">
			{[0, 1, 2].map((i) => (
				<div key={i} className="flex items-center justify-between gap-4">
					<div className="h-3 w-1/2 bg-muted" />
					<div className="h-5 w-14 bg-muted" />
				</div>
			))}
		</div>
	);
}

function LockedPatternsPreview() {
	return (
		<div className="flex items-end gap-2">
			{[40, 65, 30, 80, 55, 20, 45].map((h, i) => (
				<div key={i} className="w-full bg-muted" style={{ height: `${h}px` }} />
			))}
		</div>
	);
}
