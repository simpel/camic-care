import { APP_NAME } from "@/lib/app-name";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { getInsight } from "@repo/ai/insights";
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
							Recurring themes, which techniques actually help, and patterns in how
							you&rsquo;re feeling over time — computed from your saved sessions and
							mood check-ins.
						</PageHeader.Description>
					</PageHeader.Main>
				</PageHeader.Body>
			</PageHeader>

			<div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 py-16">
				<PaidInsights userId={user.id} />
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

// The locked/free-tier preview state (LockedInsightCard + static previews)
// was removed here — there's no free/paid feature split anymore (#113),
// every user reaches PaidInsights above. Deep insights still cost LLM
// tokens per-computation, but `getInsight` already degrades gracefully
// (serves stale/cached results, or an empty "not enough data" state) when
// credits are out, so this page doesn't need its own gate.
