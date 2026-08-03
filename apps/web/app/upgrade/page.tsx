import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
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
import { BreadcrumbPortal } from "@repo/ui/components/breadcrumb-portal";
import { PageIntro } from "@repo/ui/components/page-intro";
import { auth } from "@/lib/auth";
import { PATHNAME_HEADER, safeRedirectPath, signInUrl } from "@/lib/redirect";
import { UpgradeCard } from "@/src/features/billing/upgrade-card";

export const metadata: Metadata = {
  title: "Upgrade",
};

/**
 * The canonical Upgrade entry point (docs/plans/credits-billing-migration.md,
 * "Upgrade entry points + return-to-origin flow") — distinct from the public
 * `/pricing` marketing page. Every `UpgradeButton` across the app links here
 * with a `returnPath` query param.
 *
 * Auth-branching (signed-out → `/sign-in`) and paid-vs-unpaid branching
 * (Checkout vs. direct switch-tier call) both live here now, not in
 * `UpgradeButton` — a signed-out visitor bounces to sign-in first
 * (preserving this exact URL so they land back here after login), and
 * `UpgradeCard` itself decides Checkout vs. switch-tier based on whether the
 * viewer already has an active subscription.
 */
export default async function UpgradePage({
  searchParams,
}: {
  searchParams: Promise<{ returnPath?: string; tier?: string }>;
}) {
  const [h, params] = await Promise.all([headers(), searchParams]);
  const session = await auth.api.getSession({ headers: h });
  const returnPath = safeRedirectPath(params.returnPath) ?? "/profile/billing";

  if (!session) {
    redirect(
      signInUrl(
        `/upgrade?returnPath=${encodeURIComponent(returnPath)}${params.tier ? `&tier=${encodeURIComponent(params.tier)}` : ""}`,
      ),
    );
  }

  const profileId = await resolveProfileId(session.user.id);

  const [tiers, subscription] = await Promise.all([
    prisma.priceTier.findMany({
      where: { active: true },
      orderBy: { unitAmountCents: "asc" },
      select: { id: true, name: true, unitAmountCents: true, credits: true },
    }),
    prisma.subscription.findUnique({ where: { profileId } }),
  ]);

  const currentTierId =
    subscription && subscription.status !== "canceled"
      ? subscription.tierId
      : null;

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
              <BreadcrumbPage className="text-accent-foreground">
                Upgrade
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </BreadcrumbPortal>

      <PageIntro>
        <PageIntro.Main>
          <PageIntro.Title>
            {currentTierId ? "Switch plan" : "Upgrade"}
          </PageIntro.Title>
          <PageIntro.Description>
            {currentTierId
              ? "Change your plan — credits update at your next renewal, or right away on an upgrade."
              : "More credits for AI chat, insights, and reports — everything else is already included."}
          </PageIntro.Description>
        </PageIntro.Main>
      </PageIntro>

      <div className="mx-auto flex w-full max-w-md flex-col gap-10 px-4 py-12 sm:py-16">
        <UpgradeCard
          tiers={tiers}
          currentTierId={currentTierId}
          initialTierId={params.tier}
          returnPath={returnPath}
        />
      </div>
    </div>
  );
}
