import { headers } from "next/headers";
import Link from "next/link";
import type { Metadata } from "next";
import { prisma } from "@repo/db";
import { formatCents } from "@repo/billing/plans";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { Button } from "@repo/ui/shadcn/components/ui/button";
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
import { auth } from "@/lib/auth";
import { publicPageMetadata } from "@/lib/metadata";
import { ALL_FEATURES } from "@/lib/pricing";
import { CheckoutUpgradeToast } from "../../src/components/checkout-upgrade-toast";
import { FeatureList } from "../../src/components/feature-list";
import { McpUrlCopy } from "../../src/components/mcp-url-copy";
import { PrivacyNote } from "../../src/features/pricing/privacy-note";

export const metadata: Metadata = publicPageMetadata({
  title: "Pricing",
  description:
    "Every feature, on every plan — techniques, AI insights, in-app chat, and progress reports are included from $0. The only thing that changes between tiers is how many AI credits you get each month.",
  path: "/pricing",
});

export default async function PricingPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  const mcpUrl = `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/api/mcp`;

  // Every tier — $0 included — gets every feature (see #113, "Remove
  // gated-feature tiering"); the only thing that differs is credits/month,
  // so the table below reads straight from the live catalog rather than a
  // hardcoded free-vs-paid split. /upgrade owns all picking logic
  // (auth-branch, checkout-vs-switch-tier, current-plan state) — every row's
  // CTA just links there with `tier` preselected, no session/entitlements
  // branching needed here.
  const tiers = await prisma.priceTier.findMany({
    where: { active: true },
    orderBy: { unitAmountCents: "asc" },
    select: { id: true, name: true, unitAmountCents: true, credits: true },
  });

  return (
    <div className="flex flex-col">
      <CheckoutUpgradeToast />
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
                Pricing
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </BreadcrumbPortal>

      <PageIntro>
        <PageIntro.Main>
          <PageIntro.Title>Every feature, on every plan.</PageIntro.Title>
          <PageIntro.Description>
            Techniques, AI insights, in-app chat, persistent memory, and
            progress reports are included from $0 — nothing is ever locked
            behind a paywall. The only thing that changes between tiers is how
            many AI credits you get each month.
          </PageIntro.Description>
        </PageIntro.Main>
      </PageIntro>

      <div className="mx-auto flex w-full container-standard flex-col gap-12 px-4 py-12 sm:py-16">
        <FeatureList features={ALL_FEATURES} />

        <div className="flex flex-col gap-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Plan</TableHead>
                <TableHead>Price</TableHead>
                <TableHead>Credits / month</TableHead>
                <TableHead className="text-right">&nbsp;</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {tiers.map((tier) => (
                <TableRow key={tier.id}>
                  <TableCell className="font-medium">{tier.name}</TableCell>
                  <TableCell>
                    {tier.unitAmountCents === 0
                      ? "Free"
                      : `${formatCents(tier.unitAmountCents)}/mo`}
                  </TableCell>
                  <TableCell className="tabular-nums">{tier.credits}</TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      render={
                        <Link
                          href={`/upgrade?tier=${tier.id}&returnPath=${encodeURIComponent("/pricing")}`}
                        />
                      }
                      nativeButton={false}
                    >
                      {session ? "Choose" : "Sign in"}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className="text-xs text-muted-foreground">
            Credits reset each billing period — unused credits don&rsquo;t roll
            over.
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium text-foreground">
            However you sign up, you can always talk to Claude directly — no
            credits, no cost — by pasting this link into Claude (Settings &rarr;
            Connectors):
          </p>
          <McpUrlCopy url={mcpUrl} />
        </div>

        <PrivacyNote />
      </div>
    </div>
  );
}
