import { APP_NAME } from "@/lib/app-name";
import { headers } from "next/headers";
import Link from "next/link";
import type { Metadata } from "next";
import { prisma } from "@repo/db";
import { getUsageCostByProfile } from "@repo/db/queries";
import { formatUsageUsd } from "@repo/billing/plans";
import { PAID_STATUSES } from "@repo/billing";
import { PAID_PLAN_PRICE_USD } from "@/lib/pricing";
import { getCompStatusByProfileId } from "../../../src/features/admin/users/comp-status";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { PageHeader } from "@repo/ui/components/page-header";
import { WordMark } from "@repo/ui/components/word-mark";
import { auth } from "@/lib/auth";
import { HeaderNav } from "../../../src/components/header-nav";
import { UsersTable } from "../../../src/features/admin/users/users-table";

export const metadata: Metadata = {
  title: "Admin: Users",
};

/** Start of the current calendar month, UTC — same window `LlmCostPanel` uses. */
function monthStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

export default async function AdminUsersPage() {
  const now = new Date();
  const [session, users, costByProfile] = await Promise.all([
    auth.api.getSession({ headers: await headers() }),
    prisma.user.findMany({
      // techniqueUsages lives on the user's Profile now, so reach it through
      // the relation and flatten back to the shape the table expects.
      // `freePaidTier` no longer exists — a comp is a real subscription (see
      // docs/plans/credits-billing-migration.md).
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
    getUsageCostByProfile({ from: monthStart(now), to: now }),
  ]);

  const costByProfileId = new Map(costByProfile.map((row) => [row.profileId, row.costMicroUsd]));
  const planPriceMicroUsd = Math.round(PAID_PLAN_PRICE_USD * 1_000_000);

  // Whether a paying user's subscription is actually an admin comp — checked
  // against Stripe, not the local DB, since `Subscription` carries no local
  // "this is a comp" flag. Needed so the table only offers "revoke free
  // access" for an actual comp, never for a real paying subscriber —
  // clicking it on a real subscription would otherwise hit the revoke
  // endpoint's now-correct 409 guard rather than do anything, but shouldn't
  // be offered as an action in the first place.
  const compByProfileId = await getCompStatusByProfileId(users);

  const usersWithFreePaidTier = users.map((user) => {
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
                <BreadcrumbPage className="text-accent-foreground">Users</BreadcrumbPage>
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
            <PageHeader.Title>Users</PageHeader.Title>
            <PageHeader.Description>
              Right-click on a row to manage free paid tier access or view AI usage.
            </PageHeader.Description>
          </PageHeader.Main>
        </PageHeader.Body>
      </PageHeader>

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-16">
        <UsersTable
          initialUsers={usersWithFreePaidTier}
          currentUserId={session!.user.id}
        />
      </div>
    </div>
  );
}
