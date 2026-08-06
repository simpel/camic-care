import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { getEntitlements } from "@repo/billing";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@repo/ui/shadcn/components/ui/card";
import { AlertTriangle } from "lucide-react";
import { BreadcrumbPortal } from "@repo/ui/components/breadcrumb-portal";
import { PageIntro } from "@repo/ui/components/page-intro";
import { Section } from "@repo/ui/components/section";
import { auth } from "@/lib/auth";
import { BackRow } from "@/src/components/back-row";
import { ProfileNav } from "@/src/components/profile-nav";
import { UpgradeButton } from "@/src/components/upgrade-button";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { ManageSubscriptionButton } from "../../../src/features/profile/billing/manage-subscription-button";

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

	const [entitlements, subscription] = await Promise.all([
		getEntitlements(user.id),
		prisma.subscription.findUnique({ where: { profileId }, include: { tier: true } }),
	]);

	// Has a real Stripe subscription (vs. e.g. a signup that hasn't been
	// enrolled yet) — this page is specifically about subscription/billing
	// state, so it derives its own check from the already-fetched
	// `subscription` row rather than the removed `Entitlements.paid` (which
	// used to conflate "has a subscription" with "can use paid features" —
	// there's no such feature gate anymore, see #113).
	const hasSubscription = !!subscription;

	const tierCredits = subscription?.tier.credits ?? 0;
	const creditsPercent =
		tierCredits > 0 ? Math.min(100, Math.round((entitlements.creditsBalance / tierCredits) * 100)) : 0;

	return (
		<div className="flex flex-col">
			<BreadcrumbPortal>
				<BackRow label="Billing" />
			</BreadcrumbPortal>

			<PageIntro>
				<PageIntro.Main>
					<PageIntro.Title>Billing</PageIntro.Title>
					<PageIntro.Description>
						{hasSubscription
							? `Your subscription (${subscription?.tier.name ?? "—"}) and credits this period.`
							: "You're on the Free plan — one-shot technique help. Upgrade to unlock memory, mood tracking, session history, AI insights, and in-app chat."}
					</PageIntro.Description>
				</PageIntro.Main>
			</PageIntro>

			<div className="mx-auto flex w-full container-standard px-4 pb-4">
				<ProfileNav current="billing" />
			</div>

			<div className="mx-auto flex w-full container-standard flex-col gap-6 px-4 pb-16">
				{entitlements.status === "past_due" && (
					<div className="flex items-start gap-3 border-2 border-destructive bg-destructive/10 p-4 text-sm text-foreground">
						<AlertTriangle className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
						<div className="flex flex-col gap-2">
							<p className="text-balance">
								Your last payment failed. Update your payment method to keep{" "}
								{subscription?.tier.name ?? "your plan"} — access continues for now, but
								will pause if this isn&rsquo;t resolved soon.
							</p>
							<ManageSubscriptionButton className="self-start" />
						</div>
					</div>
				)}

				<Section>
					<Section.Content>
						<Card>
							<CardHeader>
								<CardDescription>
									{hasSubscription ? subscription.tier.name : "Free"}
								</CardDescription>
								<CardTitle className="text-lg font-medium tabular-nums">
									{entitlements.creditsBalance}
									{hasSubscription ? ` / ${tierCredits}` : ""} credits left
								</CardTitle>
							</CardHeader>
							<CardContent className="flex flex-col gap-4">
								{hasSubscription && (
									<div className="h-3 w-full border-2 border-border bg-secondary">
										<div
											className="h-full bg-primary transition-[width]"
											style={{ width: `${creditsPercent}%` }}
										/>
									</div>
								)}
								{hasSubscription && entitlements.periodEnd && (
									<p className="text-sm text-muted-foreground text-balance">
										{subscription.cancelAtPeriodEnd
											? `Cancels at the end of the current period, on ${formatDate(entitlements.periodEnd)}.`
											: `Renews on ${formatDate(entitlements.periodEnd)}.`}
									</p>
								)}
								<div className="flex flex-wrap items-center gap-3">
									<UpgradeButton returnPath="/profile/billing" />
									{hasSubscription && <ManageSubscriptionButton />}
								</div>
							</CardContent>
						</Card>
					</Section.Content>
				</Section>
			</div>
		</div>
	);
}
