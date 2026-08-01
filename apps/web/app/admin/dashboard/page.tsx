import { APP_NAME } from "@/lib/app-name";
import { cookies, headers } from "next/headers";
import Link from "next/link";
import type { Metadata } from "next";
import { prisma } from "@repo/db";
import {
  getAdminDigestSnapshot,
  getAdminDigestWindowMetrics,
  getUsageCostByProfile,
  getUsageCostSummary,
  listInviteCodes,
  listWaitlistEntries,
} from "@repo/db/queries";
import { BASE_PRICE_USD_CENTS, formatCents, formatUsageUsd } from "@repo/billing/plans";
import { PAID_STATUSES } from "@repo/billing";
import { formatMicroUsd } from "@repo/ai";
import { PAID_PLAN_PRICE_USD } from "@/lib/pricing";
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
import { StatTile } from "@repo/ui/components/stat-tile";
import { WordMark } from "@repo/ui/components/word-mark";
import { auth } from "@/lib/auth";
import { HeaderNav } from "../../../src/components/header-nav";
import { StatsPeriodSelector } from "../../../src/components/stats-period-selector";
import { UsersTable } from "../../../src/features/admin/users/users-table";
import { InviteCodesTable } from "../../../src/features/admin/invite-codes/invite-codes-table";
import { getCompStatusByProfileId } from "../../../src/features/admin/users/comp-status";
import { WaitlistTable } from "../../../src/features/admin/invite-codes/waitlist-table";
import { LlmCostPanel } from "../../../src/features/admin/billing/llm-cost-panel";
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

/** Start of the current UTC day — this page's "today" window is a live
 * equivalent of the cron's cursor-based one (see app/api/cron/admin-digest),
 * just anchored to the calendar day instead of "since the last run". */
function todayStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/** Start of the current calendar month, UTC — matches LlmCostPanel's window
 * so the cost figure shown here as a tile is the same one its table breaks
 * down by model. */
function monthStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/** Tokens as a compact count, matching LlmCostPanel/you/billing's phrasing. */
function formatTokens(tokens: number): string {
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(2)}M`;
  if (tokens >= 1_000) return `${Math.round(tokens / 1_000)}k`;
  return String(tokens);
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
    activity,
    snapshot,
    prevUserCount,
    usageSummary,
    prevUsageSummary,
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
    getAdminDigestWindowMetrics(todayStart(now), now),
    getAdminDigestSnapshot(BASE_PRICE_USD_CENTS),
    prisma.user.count({ where: { createdAt: { lt: from } } }),
    getUsageCostSummary({ from, to }),
    getUsageCostSummary({ from: prevFrom, to: prevTo }),
    getUsageCostByProfile({ from: monthStart(now), to: now }),
  ]);

  const costByProfileId = new Map(monthCostByProfile.map((row) => [row.profileId, row.costMicroUsd]));
  const planPriceMicroUsd = Math.round(PAID_PLAN_PRICE_USD * 1_000_000);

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
    const isPaid = !!user.profile.subscription && PAID_STATUSES.includes(user.profile.subscription.status);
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

  // Same shape as the daily digest email (app/api/cron/admin-digest): today's
  // activity, fixed to the calendar day regardless of the page's period
  // selector, so this stays a live equivalent of the digest.
  const activityStats = [
    { label: "New signups", value: activity.newSignups },
    { label: "Waitlist signups", value: activity.waitlistSignups },
    { label: "Logins", value: activity.logins },
    { label: "Sessions started", value: activity.sessionsStarted },
    { label: "Invite codes activated", value: activity.activatedInviteCodes },
  ];

  const totalsStats = [
    {
      label: "Total users",
      value: snapshot.totalUsers,
      trend: computeTrend(snapshot.totalUsers, prevUserCount),
    },
    {
      label: "Active subscriptions",
      value: snapshot.activeSubscriptions,
      trend: undefined,
    },
    { label: "MRR", value: formatCents(snapshot.mrrCents), trend: undefined },
  ];

  const billingStats = [
    {
      label: "LLM cost",
      value: formatMicroUsd(usageSummary.costMicroUsd),
      trend: computeTrend(usageSummary.costMicroUsd, prevUsageSummary.costMicroUsd),
    },
    {
      label: "Tokens",
      value: formatTokens(usageSummary.totalTokens),
      trend: computeTrend(usageSummary.totalTokens, prevUsageSummary.totalTokens),
    },
    {
      label: "Calls",
      value: usageSummary.calls,
      trend: computeTrend(usageSummary.calls, prevUsageSummary.calls),
    },
  ];

  return (
    <div className="flex flex-col">
      <PageHeader>
        <PageHeader.Breadcrumb>
          <PageHeader.Brand>
            <Link href="/admin">
              <WordMark>{APP_NAME}</WordMark>
            </Link>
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
                  render={<Link href="/admin" />}
                  className="text-accent-foreground/70 hover:text-accent-foreground"
                >
                  Admin
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator className="text-accent-foreground/50" />
              <BreadcrumbItem>
                <BreadcrumbPage className="text-accent-foreground">Dashboard</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <PageHeader.BreadcrumbActions>
            <HeaderNav loggedIn />
          </PageHeader.BreadcrumbActions>
        </PageHeader.Breadcrumb>

        <PageHeader.Body>
          <PageHeader.Main>
            <PageHeader.Eyebrow>Admin</PageHeader.Eyebrow>
            <PageHeader.Title>Dashboard</PageHeader.Title>
            <PageHeader.Description>
              Today&rsquo;s activity and business totals — the live version of the
              daily admin digest email — plus Users, Invite codes, and Billing
              management in one place. For usage analytics (techniques, tool
              activity), see{" "}
              <Link href="/admin/statistics" className="underline">
                Statistics
              </Link>
              .
            </PageHeader.Description>
          </PageHeader.Main>
        </PageHeader.Body>
      </PageHeader>

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-16 px-4 py-16">
        <div className="flex items-center justify-between gap-4">
          <p className="text-sm text-muted-foreground">
            Totals and Billing trends compare against the prior {STATS_PERIOD_LABELS[period]}{" "}
            period. Today stays fixed to the calendar day.
          </p>
          <StatsPeriodSelector value={period} />
        </div>

        <section className="flex flex-col gap-6">
          <Heading>Today</Heading>
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-5">
            {activityStats.map((stat) => (
              <div key={stat.label} className="flex flex-col gap-1">
                <span className="text-3xl font-semibold tabular-nums">{stat.value}</span>
                <span className="text-sm text-muted-foreground">{stat.label}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-6">
          <Heading>Totals</Heading>
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-5">
            {totalsStats.map((stat) => (
              <StatTile key={stat.label} label={stat.label} value={stat.value} trend={stat.trend} />
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-6">
          <Heading>Billing ({STATS_PERIOD_LABELS[period]})</Heading>
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-5">
            {billingStats.map((stat) => (
              <StatTile key={stat.label} label={stat.label} value={stat.value} trend={stat.trend} />
            ))}
          </div>
          <LlmCostPanel className="ring-0" hideSummary />
        </section>

        <section className="flex flex-col gap-6">
          <Heading>Users</Heading>
          <UsersTable initialUsers={usersWithFreePaidTier} currentUserId={session!.user.id} />
        </section>

        <section className="flex flex-col gap-6">
          <Heading>Invite codes</Heading>
          <InviteCodesTable initialCodes={inviteCodes} />
          <WaitlistTable initialEntries={waitlistEntries} />
        </section>
      </div>
    </div>
  );
}
