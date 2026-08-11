import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { auth } from "@/lib/auth";
import { privatePageMetadata } from "@/lib/metadata";
import {
	parseStatsPeriod,
	STATS_PERIOD_COOKIE,
	type StatsPeriod,
} from "@/lib/stats-period";
import {
	analyzeSessions,
	countUnifiedSessions,
	getCheckinStreak,
	getCheckinTrend,
	listGoals,
	listRecentCheckins,
} from "@repo/db/queries";
import { getCachedInsight } from "@repo/ai/insights";
import { InsightsDashboard } from "@/src/features/insights/insights-dashboard";

export const metadata: Metadata = privatePageMetadata({
	title: "Insights & Progress",
	description: "Personalized mood trends, active goals, technique usage, and key takeaways.",
});

const PERIOD_DAYS: Record<StatsPeriod, number> = {
	"1d": 1,
	"7d": 7,
	"30d": 30,
	ytd: 365,
	"12m": 365,
};

export default async function InsightsPage() {
	const session = await auth.api.getSession({ headers: await headers() });
	if (!session) {
		redirect("/sign-in");
	}

	const cookieStore = await cookies();
	const period = parseStatsPeriod(cookieStore.get(STATS_PERIOD_COOKIE)?.value);
	const windowDays = PERIOD_DAYS[period];

	const userId = session.user.id;
	const firstName = (session.user.name || session.user.email).split(" ")[0] ?? session.user.email;

	const [
		checkinTrend,
		checkinStreak,
		goals,
		totalSessions,
		recentCheckins,
		sessionsAnalysis,
		themesInsight,
		effectivenessInsight,
		patternsInsight,
	] = await Promise.all([
		getCheckinTrend(userId, windowDays),
		getCheckinStreak(userId),
		listGoals(userId),
		countUnifiedSessions(userId),
		listRecentCheckins(userId, 10),
		analyzeSessions(userId),
		getCachedInsight(userId, "themes"),
		getCachedInsight(userId, "effectiveness"),
		getCachedInsight(userId, "patterns"),
	]);

	return (
		<div className="flex flex-col">
			<InsightsDashboard
				period={period}
				userFirstName={firstName}
				checkinTrend={checkinTrend}
				checkinStreak={checkinStreak}
				goals={goals}
				totalSessions={totalSessions}
				recentCheckins={recentCheckins}
				sessionsAnalysis={sessionsAnalysis}
				themesInsight={themesInsight}
				effectivenessInsight={effectivenessInsight}
				patternsInsight={patternsInsight}
			/>
		</div>
	);
}
