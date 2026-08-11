import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { getEntitlements } from "@repo/billing";
import { getDailyCreditBalance } from "@repo/db/queries";
import { CreditChart } from "@/src/features/profile/billing/credit-chart";

import { AlertTriangle } from "lucide-react";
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
import { UpgradeButton } from "@/src/components/upgrade-button";
import { BuyCreditsButton } from "@/src/components/buy-credits-button";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { ManageSubscriptionButton } from "@/src/features/profile/billing/manage-subscription-button";

export const metadata: Metadata = {
	title: "Billing",
};

function formatDate(date: Date): string {
	return date.toLocaleDateString("en-US", {
		month: "long",
		day: "numeric",
		year: "numeric",
	});
}

export default async function BillingPage() {
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	if (!session) {
		redirect(signInUrl(h.get(PATHNAME_HEADER)));
	}
	const user = session.user;
	const profileId = await resolveProfileId(user.id);

	const [entitlements, subscription, dailyCredits] = await Promise.all([
		getEntitlements(user.id),
		prisma.subscription.findUnique({ where: { profileId }, include: { tier: true } }),
		getDailyCreditBalance(profileId, 30),
	]);

	// Has a real Stripe subscription (vs. e.g. a signup that hasn't been
	// enrolled yet) — this page is specifically about subscription/billing
	// state, so it derives its own check from the already-fetched
	// `subscription` row rather than the removed `Entitlements.paid` (which
	// used to conflate "has a subscription" with "can use paid features" —
	// there's no such feature gate anymore, see #113).
	const hasSubscription = !!subscription;

	const tierCredits = subscription?.tier.credits ?? 0;
	// The "X / Y this period" progress bar tracks the subscription bucket
	// specifically, not the combined total — a top-up sitting on top would
	// otherwise push the ratio past 100% and make a half-used period look
	// full. The top-up portion (if any) is called out separately below,
	// since it's not part of "this period's" allotment at all (see
	// BillingAccount's schema doc comment): it persists across renewal.
	const creditsPercent =
		tierCredits > 0 ? Math.min(100, Math.round((entitlements.subscriptionCreditsBalance / tierCredits) * 100)) : 0;

	const daysUntilRenewal =
		hasSubscription && entitlements.periodEnd
			? Math.max(0, Math.ceil((entitlements.periodEnd.getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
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
							<BreadcrumbPage className="text-accent-foreground">Billing</BreadcrumbPage>
						</BreadcrumbItem>
					</BreadcrumbList>
				</Breadcrumb>
			</BreadcrumbPortal>

			<PageIntro className="pt-0 px-0 pb-6">
				<PageIntro.Main className="max-w-none w-full">
					<div className="flex w-full flex-wrap items-center justify-between gap-4">
						<PageIntro.Title>Billing</PageIntro.Title>
						<PageIntro.Actions>
							<BuyCreditsButton returnPath="/account/billing" variant="outline" />
							<UpgradeButton returnPath="/account/billing" />
							{hasSubscription && <ManageSubscriptionButton />}
						</PageIntro.Actions>
					</div>
					<PageIntro.Description className="max-w-prose">
						{hasSubscription
							? `Your subscription (${subscription?.tier.name ?? "your plan"}) and credits this period.`
							: "You're on the Free plan: one-shot technique help. Upgrade to get memory, mood tracking, session history, AI insights, and in-app chat."}
					</PageIntro.Description>
				</PageIntro.Main>
			</PageIntro>

			<div className="flex flex-col gap-6">
				{entitlements.status === "past_due" && (
					<div className="flex items-start gap-3 border-2 border-destructive bg-destructive/10 p-4 text-sm text-foreground max-w-prose">
						<AlertTriangle className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
						<div className="flex flex-col gap-2 max-w-prose">
							<p className="text-balance max-w-prose">
								Your last payment failed. Update your payment method to keep{" "}
								{subscription?.tier.name ?? "your plan"}. Access continues for now, but
								will pause if this isn&apos;t resolved soon.
							</p>
							<ManageSubscriptionButton className="self-start" />
						</div>
					</div>
				)}

				<Section>
					<Section.Content>

						<div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start mb-8 border-b-2 border-border/50 pb-8">
							<div className="flex flex-col gap-2">
								<h3 className="text-sm font-medium text-muted-foreground">Credits Available</h3>
								<p className="text-3xl font-medium tabular-nums">
									{entitlements.creditsBalance}
									{hasSubscription && <span className="text-muted-foreground text-xl"> / {tierCredits}</span>}
								</p>
								{hasSubscription && (
									<div className="h-1.5 w-full bg-secondary overflow-hidden mt-2 max-w-[200px]">
										<div
											className="h-full bg-primary transition-[width]"
											style={{ width: `${creditsPercent}%` }}
										/>
									</div>
								)}
								{entitlements.topupCreditsBalance > 0 && (
									<p className="text-sm text-muted-foreground">
										Includes {entitlements.topupCreditsBalance} top-up credit
										{entitlements.topupCreditsBalance === 1 ? "" : "s"}: carries over, doesn&apos;t expire at renewal.
									</p>
								)}
							</div>

							<div className="flex flex-col gap-2">
								<h3 className="text-sm font-medium text-muted-foreground">Next Renewal</h3>
								<p className="text-3xl font-medium tabular-nums">
									{daysUntilRenewal !== null ? `${daysUntilRenewal} Days` : "-"}
								</p>
								<p className="text-sm text-muted-foreground">
									{hasSubscription && entitlements.periodEnd
										? (subscription.cancelAtPeriodEnd ? `Cancels ${formatDate(entitlements.periodEnd)}` : formatDate(entitlements.periodEnd))
										: "Free Tier"}
								</p>
							</div>
						</div>

						{dailyCredits.length > 0 && (
							<div className="flex flex-col gap-4">
								<h3 className="text-lg font-medium text-foreground">Usage History</h3>
								<CreditChart data={dailyCredits} />
							</div>
						)}
					</Section.Content>
				</Section>
			</div>
		</div>
	);
}
