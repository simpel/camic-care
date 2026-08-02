import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { getInsight } from "@repo/ai/insights";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { Heading } from "@repo/ui/components/heading";
import { auth } from "@/lib/auth";
import { BackRow } from "@/src/components/back-row";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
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
		<div className="mx-auto flex w-full container-standard flex-col gap-8 px-4 py-8">
			<BackRow label="Insights" />
			<PaidInsights userId={user.id} />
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
		include: { technique: { include: { area: true, school: true } } },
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
									{usage.technique.area.name}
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
