import { headers } from "next/headers";
import Link from "next/link";
import type { Metadata } from "next";
import { prisma } from "@repo/db";
import { getUsageCostByProfile, listInviteStatusByEmail } from "@repo/db/queries";
import { formatUsageUsd } from "@repo/billing/plans";
import { PAID_STATUSES, getBasePriceUsdCentsOrNull } from "@repo/billing";
import { getCompStatusByProfileId } from "@/src/features/admin/users/comp-status";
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
import { auth } from "@/lib/auth";
import { UsersTable } from "@/src/features/admin/users/users-table";

export const metadata: Metadata = {
  title: "Admin: Users",
};

/** Start of the current calendar month, UTC — same window `LlmCostPanel` uses. */
function monthStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

export default async function AdminUsersPage() {
  const now = new Date();
  const [session, users, costByProfile, basePriceUsdCents] = await Promise.all([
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
    getBasePriceUsdCentsOrNull(),
  ]);

  const costByProfileId = new Map(
    costByProfile.map((row) => [row.profileId, row.costMicroUsd]),
  );
  // `null` when the price catalog hasn't synced for this Stripe mode yet
  // (e.g. a Preview environment whose sandbox mode has no Products/Prices
  // set up — see docs/plans/credits-billing-stripe-setup.md). The user list
  // itself doesn't depend on it, so it degrades to "can't tell" rather than
  // taking the whole page down.
  const planPriceMicroUsd =
    basePriceUsdCents === null ? null : basePriceUsdCents * 10_000;

  // Account creation no longer rejects an uninvited sign-in attempt (see
  // lib/auth.tsx) — this is what makes those attempts visible here instead
  // of leaving no trace at all.
  const inviteStatusByEmail = await listInviteStatusByEmail(users.map((u) => u.email));

  // Whether a paying user's subscription is actually an admin comp — checked
  // against Stripe, not the local DB, since `Subscription` carries no local
  // "this is a comp" flag. Needed so the table only offers "revoke free
  // access" for an actual comp, never for a real paying subscriber —
  // clicking it on a real subscription would otherwise hit the revoke
  // endpoint's now-correct 409 guard rather than do anything, but shouldn't
  // be offered as an action in the first place.
  const compByProfileId = await getCompStatusByProfileId(users);

  const usersWithFreePaidTier = users.map((user) => {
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
      losingMoney:
        isPaid && planPriceMicroUsd !== null && costMicroUsd > planPriceMicroUsd,
      inviteStatus: inviteStatusByEmail.get(user.email.toLowerCase()) ?? "never-invited",
    };
  });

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
                Users
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </BreadcrumbPortal>

      <PageIntro className="pt-0 px-0 pb-6">
        <PageIntro.Main>
          <PageIntro.Eyebrow>Admin</PageIntro.Eyebrow>
          <PageIntro.Title>Users</PageIntro.Title>
          <PageIntro.Description>
            Right-click on a row to manage free paid tier access or view AI
            usage.
          </PageIntro.Description>
        </PageIntro.Main>
      </PageIntro>

      <div className="flex w-full flex-col gap-6">
        <Section>
          <Section.Heading>Users</Section.Heading>
          <Section.Content>
            <UsersTable
              initialUsers={usersWithFreePaidTier}
              currentUserId={session!.user.id}
            />
          </Section.Content>
        </Section>
      </div>
    </div>
  );
}
