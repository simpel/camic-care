import { cookies } from "next/headers";
import Link from "next/link";
import type { Metadata } from "next";
import { prisma } from "@repo/db";
import {
	getAdminDigestWindowMetrics,
	getAdminUsageActivity,
	getWaitlistStats,
} from "@repo/db/queries";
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
import { getBillingOverview } from "@/src/features/admin/billing/tier-overview";
import { GrowthCard } from "@/src/features/admin/dashboard/growth-card";
import { ProfitCard } from "@/src/features/admin/dashboard/profit-card";
import { UsageCard } from "@/src/features/admin/dashboard/usage-card";
import { WaitlistCard } from "@/src/features/admin/dashboard/waitlist-card";
import {
	computeTrend,
	getStatsPeriodRange,
	parseStatsPeriod,
	STATS_PERIOD_COOKIE,
	STATS_PERIOD_LABELS,
} from "@/lib/stats-period";

export const metadata: Metadata = {
	title: "Admin: Dashboard",
};



export default async function AdminDashboardPage() {
	const now = new Date();
	const cookieStore = await cookies();
	const period = parseStatsPeriod(cookieStore.get(STATS_PERIOD_COOKIE)?.value);
	const { from, to, prevFrom, prevTo } = getStatsPeriodRange(period, now);

	const [
		users,
		windowMetrics,
		prevWindowMetrics,
		usageActivity,
		prevUsageActivity,
		prevUserCount,
		billingOverview,
		waitlistStats,
	] = await Promise.all([
		prisma.user.findMany({
			include: {
				profile: {
					select: {
						id: true,
						_count: { select: { techniqueUsages: true } },
						subscription: { select: { id: true, status: true } },
					},
				},
			},
			orderBy: { createdAt: "desc" },
		}),
		getAdminDigestWindowMetrics(from, to),
		getAdminDigestWindowMetrics(prevFrom, prevTo),
		getAdminUsageActivity(from, to),
		getAdminUsageActivity(prevFrom, prevTo),
		prisma.user.count({ where: { createdAt: { lt: from } } }),
		getBillingOverview({ from, to, prevFrom, prevTo }),
		getWaitlistStats(),
	]);

	const totalUsers = users.length;
	const mrrStat = billingOverview.stats.find((stat) => stat.label === "MRR")!;
	const costStat = billingOverview.stats.find((stat) => stat.label === "AI cost")!;
	const marginStat = billingOverview.stats.find((stat) => stat.label === "Margin")!;


	return (
		<div className="flex flex-col">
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
							<BreadcrumbLink
								render={<Link href="/admin" />}
								className="text-accent-foreground/70 hover:text-accent-foreground"
							>
								Admin
							</BreadcrumbLink>
						</BreadcrumbItem>
						<BreadcrumbSeparator className="text-accent-foreground/50" />
						<BreadcrumbItem>
							<BreadcrumbPage className="text-accent-foreground">
								Dashboard
							</BreadcrumbPage>
						</BreadcrumbItem>
					</BreadcrumbList>
				</Breadcrumb>
			</BreadcrumbPortal>

			<PageIntro>
				<PageIntro.Main>
					<PageIntro.Eyebrow>Admin</PageIntro.Eyebrow>
					<PageIntro.Title>Dashboard</PageIntro.Title>

				</PageIntro.Main>
			</PageIntro>

			<div className="mx-auto flex w-full container-standard flex-col px-4 pb-16">
				<Section>
					<Section.Heading>Overview</Section.Heading>
					<Section.Intro>
						Trends compare against the prior {STATS_PERIOD_LABELS[period]}{" "}
						period.
					</Section.Intro>
					<Section.Content>
						<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
							<GrowthCard
								totalUsers={totalUsers}
								totalUsersTrend={computeTrend(totalUsers, prevUserCount)}
								newSignups={windowMetrics.newSignups}
								newSignupsTrend={computeTrend(
									windowMetrics.newSignups,
									prevWindowMetrics.newSignups,
								)}
							/>
							<ProfitCard
								marginUsd={marginStat.value}
								marginTrend={marginStat.trend}
								mrrUsd={mrrStat.value}
								costUsd={costStat.value}
							/>
							<UsageCard
								checkins={usageActivity.checkins}
								checkinsTrend={computeTrend(usageActivity.checkins, prevUsageActivity.checkins)}
								sessions={usageActivity.sessions}
								sessionsTrend={computeTrend(usageActivity.sessions, prevUsageActivity.sessions)}
								chatMessages={usageActivity.chatMessages}
								chatMessagesTrend={computeTrend(
									usageActivity.chatMessages,
									prevUsageActivity.chatMessages,
								)}
							/>
							<WaitlistCard
								notInvited={waitlistStats.notInvited}
								invited={waitlistStats.invited}
							/>
						</div>
					</Section.Content>
				</Section>


			</div>
		</div>
	);
}
