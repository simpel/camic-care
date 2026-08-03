import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@repo/db";
import { formatMicroUsd } from "@repo/ai";
import { PAID_STATUSES } from "@repo/billing";
import { getCompStatusByProfileId } from "../../../../src/features/admin/users/comp-status";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/shadcn/components/ui/card";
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
import { cn } from "@repo/ui/shadcn/lib/utils";
import { formatCents } from "@repo/billing/plans";
import { getBasePriceUsdCents } from "@repo/billing";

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
  const { userId } = await params;

  const basePriceUsdCents = await getBasePriceUsdCents();
  // Plan price in micro-USD, for comparing directly against `costMicroUsd`.
  const paidPlanPriceMicroUsd = basePriceUsdCents * 10_000;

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
  const compByProfileId = await getCompStatusByProfileId([user]);
  const isComp = isPaid && (compByProfileId.get(user.profile.id) ?? false);

  const now = new Date();
  const MONTHS = 6;
  const monthWindows = Array.from({ length: MONTHS }, (_, i) => ({
    from: monthStart(now, MONTHS - 1 - i),
    to: monthStart(now, MONTHS - 2 - i),
  }));

  const monthlyCosts = await Promise.all(
    monthWindows.map(({ from, to }) =>
      prisma.llmUsage.aggregate({
        _sum: { costMicroUsd: true },
        where: { profileId, createdAt: { gte: from, lt: to } },
      }),
    ),
  );

  const trend = monthWindows.map(({ from }, i) => ({
    month: formatMonth(from),
    costMicroUsd: monthlyCosts[i]!._sum.costMicroUsd ?? 0,
  }));

  const thisMonthCostMicroUsd = trend[trend.length - 1]!.costMicroUsd;
  const losingMoney =
    isPaid && thisMonthCostMicroUsd > paidPlanPriceMicroUsd;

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

      <PageIntro>
        <PageIntro.Main>
          <PageIntro.Eyebrow>Admin</PageIntro.Eyebrow>
          <PageIntro.Title>{user.name || user.email}</PageIntro.Title>
          <PageIntro.Description>{user.email}</PageIntro.Description>
        </PageIntro.Main>
      </PageIntro>

      <div className="mx-auto flex w-full container-standard flex-col gap-6 px-4 py-16">
        <Card>
          <CardHeader>
            <CardDescription>Subscription</CardDescription>
            <CardTitle className="text-lg font-medium capitalize">
              {isComp
                ? "Free paid tier grant"
                : (user.profile.subscription?.status ??
                  "Free (no subscription)")}
            </CardTitle>
          </CardHeader>
          {user.profile.subscription?.currentPeriodEnd && (
            <CardContent className="text-sm text-muted-foreground">
              {user.profile.subscription.cancelAtPeriodEnd
                ? `Cancels on ${user.profile.subscription.currentPeriodEnd.toLocaleDateString()}.`
                : `Renews on ${user.profile.subscription.currentPeriodEnd.toLocaleDateString()}.`}
            </CardContent>
          )}
        </Card>

        <Card className={cn(losingMoney && "border-destructive")}>
          <CardHeader>
            <CardDescription>AI cost this month</CardDescription>
            <CardTitle
              className={cn(
                "text-lg font-medium tabular-nums",
                losingMoney && "text-destructive",
              )}
            >
              {formatMicroUsd(thisMonthCostMicroUsd)}
              {isPaid && ` / ${formatCents(basePriceUsdCents)} paid`}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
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
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
