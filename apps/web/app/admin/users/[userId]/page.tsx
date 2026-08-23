import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@repo/db";
import { formatMicroUsd } from "@repo/ai";
import { PAID_STATUSES } from "@repo/billing";
import { getCompStatusByProfileId } from "@/src/features/admin/users/comp-status";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/shadcn/components/ui/table";
import { BreadcrumbPortal } from "@repo/ui/components/breadcrumb-portal";
import { PageIntro } from "@repo/ui/components/page-intro";
import { Section } from "@repo/ui/components/section";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { formatCents } from "@repo/billing/plans";
import { getBasePriceUsdCentsOrNull } from "@repo/billing";

export const metadata: Metadata = {
  title: "Admin: User",
};

/** Start of the month `monthsAgo` months before `now`, UTC. */
function monthStart(now: Date, monthsAgo: number): Date {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsAgo, 1),
  );
}

function formatMonth(date: Date): string {
  return date.toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export default async function AdminUserDetailPage({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  // `params` and the base price are independent of each other, so they run
  // together rather than the price lookup sitting in front of a param read
  // that doesn't need it. `basePriceUsdCents` is `null` when the price
  // catalog hasn't synced for this Stripe mode yet (e.g. a Preview
  // environment whose sandbox mode has no Products/Prices set up — see
  // docs/plans/credits-billing-stripe-setup.md); this page still needs to
  // work for everything that doesn't depend on it.
  const [{ userId }, basePriceUsdCents] = await Promise.all([
    params,
    getBasePriceUsdCentsOrNull(),
  ]);
  // Plan price in micro-USD, for comparing directly against `costMicroUsd`.
  const paidPlanPriceMicroUsd =
    basePriceUsdCents === null ? null : basePriceUsdCents * 10_000;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      profile: {
        select: {
          id: true,
          subscription: {
            select: {
              id: true,
              status: true,
              currentPeriodStart: true,
              currentPeriodEnd: true,
              cancelAtPeriodEnd: true,
            },
          },
        },
      },
    },
  });
  if (!user) notFound();

  const profileId = user.profile.id;
  // `FreePaidTier` no longer exists — a comp is a real subscription with a
  // 100%-off coupon, checked against Stripe (see
  // apps/web/app/admin/users/page.tsx and @repo/billing's
  // `isCompSubscription`), so "paid" is just "has a subscription in a paid
  // status", same predicate as `paidProfileWhere`.
  const isPaid =
    !!user.profile.subscription &&
    PAID_STATUSES.includes(user.profile.subscription.status);

  const now = new Date();
  const MONTHS = 6;
  const monthWindows = Array.from({ length: MONTHS }, (_, i) => ({
    from: monthStart(now, MONTHS - 1 - i),
    to: monthStart(now, MONTHS - 2 - i),
  }));

  // Neither depends on the other's result — both just depend on `user`,
  // resolved above — so they run together instead of the comp-status check
  // sitting in front of the monthly-cost aggregates.
  const [compByProfileId, monthlyCosts] = await Promise.all([
    getCompStatusByProfileId([user]),
    Promise.all(
      monthWindows.map(({ from, to }) =>
        prisma.llmUsage.aggregate({
          _sum: { costMicroUsd: true },
          where: { profileId, createdAt: { gte: from, lt: to } },
        }),
      ),
    ),
  ]);
  const isComp = isPaid && (compByProfileId.get(user.profile.id) ?? false);

  const trend = monthWindows.map(({ from }, i) => ({
    month: formatMonth(from),
    costMicroUsd: monthlyCosts[i]!._sum.costMicroUsd ?? 0,
  }));

  const thisMonthCostMicroUsd = trend[trend.length - 1]!.costMicroUsd;
  const losingMoney =
    isPaid &&
    paidPlanPriceMicroUsd !== null &&
    thisMonthCostMicroUsd > paidPlanPriceMicroUsd;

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
                render={<Link href="/admin/users" />}
                className="text-accent-foreground/70 hover:text-accent-foreground"
              >
                Users
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator className="text-accent-foreground/50" />
            <BreadcrumbItem>
              <BreadcrumbPage className="text-accent-foreground">
                {user.name || user.email}
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </BreadcrumbPortal>

      <PageIntro className="pt-0 px-0 pb-6">
        <PageIntro.Main>
          <PageIntro.Eyebrow>Admin</PageIntro.Eyebrow>
          <PageIntro.Title>{user.name || user.email}</PageIntro.Title>
          <PageIntro.Description>{user.email}</PageIntro.Description>
        </PageIntro.Main>
      </PageIntro>

      <div className="flex w-full flex-col gap-6">
        <Section>
          <Section.Heading>Subscription</Section.Heading>
          <Section.Content>
            <span className="text-lg font-medium capitalize tabular-nums">
              {isComp
                ? "Free paid tier grant"
                : (user.profile.subscription?.status ??
                  "Free (no subscription)")}
            </span>
            {user.profile.subscription?.currentPeriodEnd && (
              <p className="text-sm text-muted-foreground">
                {user.profile.subscription.cancelAtPeriodEnd
                  ? `Cancels on ${user.profile.subscription.currentPeriodEnd.toLocaleDateString()}.`
                  : `Renews on ${user.profile.subscription.currentPeriodEnd.toLocaleDateString()}.`}
              </p>
            )}
          </Section.Content>
        </Section>

        <Section>
          <Section.Heading>AI cost this month</Section.Heading>
          <Section.Content>
            <span
              className={cn(
                "text-lg font-medium tabular-nums",
                losingMoney && "text-destructive",
              )}
            >
              {formatMicroUsd(thisMonthCostMicroUsd)}
              {isPaid &&
                basePriceUsdCents !== null &&
                ` / ${formatCents(basePriceUsdCents)} paid`}
            </span>
            {losingMoney && (
              <p className="text-sm text-destructive">
                This user&rsquo;s AI cost this month exceeds what they pay — a
                net loss on the plan price.
              </p>
            )}
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Month</TableHead>
                    <TableHead className="text-right">AI cost</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {trend
                    .slice()
                    .reverse()
                    .map((row) => (
                      <TableRow key={row.month}>
                        <TableCell>{row.month}</TableCell>
                        <TableCell
                          className={cn(
                            "text-right tabular-nums",
                            isPaid &&
                              paidPlanPriceMicroUsd !== null &&
                              row.costMicroUsd > paidPlanPriceMicroUsd &&
                              "text-destructive",
                          )}
                        >
                          {formatMicroUsd(row.costMicroUsd)}
                        </TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            </div>
          </Section.Content>
        </Section>
      </div>
    </div>
  );
}
