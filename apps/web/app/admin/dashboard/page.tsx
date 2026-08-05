import { cookies, headers } from "next/headers";
import Link from "next/link";
import type { Metadata } from "next";
import { prisma } from "@repo/db";
import {
	getAdminDigestWindowMetrics,
	getAdminUsageActivity,
	getUsageCostByProfile,
	listInviteCodes,
	listWaitlistEntries,
} from "@repo/db/queries";
import { formatUsageUsd } from "@repo/billing/plans";
import { PAID_STATUSES, getBasePriceUsdCents } from "@repo/billing";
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
import { MetricCard } from "@repo/ui/components/metric-card";
import { auth } from "@/lib/auth";
import { UsersTable } from "../../../src/features/admin/users/users-table";
import { InviteCodesTable } from "../../../src/features/admin/invite-codes/invite-codes-table";
import { getCompStatusByProfileId } from "../../../src/features/admin/users/comp-status";
import { WaitlistTable } from "../../../src/features/admin/invite-codes/waitlist-table";
import { getBillingOverview } from "../../../src/features/admin/billing/tier-overview";
import { GrowthCard } from "../../../src/features/admin/dashboard/growth-card";
import { ProfitCard } from "../../../src/features/admin/dashboard/profit-card";
import { UsageCard } from "../../../src/features/admin/dashboard/usage-card";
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

/** Start of the current calendar month, UTC — matches LlmCostPanel's window
 * so the per-user cost badges below match the figure its table breaks down
 * by model. */
function monthStart(now: Date): Date {
	return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

export default async function AdminDashboardPage() {
	const now = new Date();
	const cookieStore = await cookies();
	const period = parseStatsPeriod(cookieStore.get(STATS_PERIOD_COOKIE)?.value);
	const { from, to, prevFrom, prevTo } = getStatsPeriodRange(period, now);

	const [
		session,
		users,
		inviteCodes,
		waitlistEntries,
		windowMetrics,
		prevWindowMetrics,
		usageActivity,
		prevUsageActivity,
		basePriceUsdCents,
		prevUserCount,
		billingOverview,
		monthCostByProfile,
	] = await Promise.all([
		auth.api.getSession({ headers: await headers() }),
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
		listInviteCodes(),
		listWaitlistEntries(),
		getAdminDigestWindowMetrics(from, to),
		getAdminDigestWindowMetrics(prevFrom, prevTo),
		getAdminUsageActivity(from, to),
		getAdminUsageActivity(prevFrom, prevTo),
		getBasePriceUsdCents(),
		prisma.user.count({ where: { createdAt: { lt: from } } }),
		getBillingOverview({ from, to, prevFrom, prevTo }),
		getUsageCostByProfile({ from: monthStart(now), to: now }),
	]);

	const totalUsers = users.length;
	const mrrStat = billingOverview.stats.find((stat) => stat.label === "MRR")!;
	const costStat = billingOverview.stats.find((stat) => stat.label === "AI cost")!;
	const marginStat = billingOverview.stats.find((stat) => stat.label === "Margin")!;

	const costByProfileId = new Map(
		monthCostByProfile.map((row) => [row.profileId, row.costMicroUsd]),
	);
	const planPriceMicroUsd = basePriceUsdCents * 10_000;

	// Whether a paying user's subscription is actually an admin comp — checked
	// against Stripe, not the local DB (see apps/web/app/admin/users/page.tsx
	// and @repo/billing's `isCompSubscription` for why). Needed so this page's
	// embedded UsersTable doesn't offer "revoke free access" against a real
	// paying subscriber either.
	const compByProfileId = await getCompStatusByProfileId(users);

	const usersWithFreePaidTier = users.map((user) => {
		// `FreePaidTier` no longer exists — a comp is a real subscription (see
		// docs/plans/credits-billing-migration.md), so "paid" is just "has a
		// subscription in a paid status", same predicate as `paidProfileWhere`.
		const isPaid =
			!!user.profile.subscription &&
			PAID_STATUSES.includes(user.profile.subscription.status);
		const isComp = isPaid && (compByProfileId.get(user.profile.id) ?? false);
		const costMicroUsd = costByProfileId.get(user.profile.id) ?? 0;
		return {
			...user,
			_count: { techniqueUsages: user.profile._count.techniqueUsages },
			freePaidTier: isComp,
			isPaid,
			isComp,
			costLabel: formatUsageUsd(costMicroUsd),
			losingMoney: isPaid && costMicroUsd > planPriceMicroUsd,
		};
	});

	const inviteCodesMetric = {
		label: "Invite codes activated",
		value: windowMetrics.activatedInviteCodes,
		trend: computeTrend(
			windowMetrics.activatedInviteCodes,
			prevWindowMetrics.activatedInviteCodes,
		),
		href: "/admin/invite-codes",
		cta: "View invite codes",
	};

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
					<PageIntro.Description>
						Key metrics for the selected period, plus Users, Invite codes,
						and Billing management in one place. For usage analytics
						(techniques, tool activity), see{" "}
						<Link href="/admin/usage" className="underline">
							Usage
						</Link>
						.
					</PageIntro.Description>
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
							<MetricCard
								label={inviteCodesMetric.label}
								value={inviteCodesMetric.value}
								trend={inviteCodesMetric.trend}
								href={inviteCodesMetric.href}
								cta={inviteCodesMetric.cta}
							/>
						</div>
					</Section.Content>
				</Section>


			</div>
		</div>
	);
}
