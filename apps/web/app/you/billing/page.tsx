import { APP_NAME } from "@/lib/app-name";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { getEntitlements } from "@repo/billing";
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
import { AlertTriangle } from "lucide-react";
import { Heading } from "@repo/ui/components/heading";
import { PageHeader } from "@repo/ui/components/page-header";
import { WordMark } from "@repo/ui/components/word-mark";
import { HeaderNav } from "../../../src/components/header-nav";
import { auth } from "@/lib/auth";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { CheckoutUpgradeToast } from "../../../src/components/checkout-upgrade-toast";
import { UpgradeCard } from "../../../src/features/billing/upgrade-card";
import { ManageSubscriptionButton } from "../../../src/features/you/billing/manage-subscription-button";

export const metadata: Metadata = {
	title: "Billing",
};

// Friendly labels for LlmUsage.feature values (keys match @repo/ai's
// Feature type). Unknown feature strings fall back to a title-cased
// rendering of the raw key instead of disappearing or throwing.
const FEATURE_LABELS: Record<string, string> = {
	chat: "Chat",
	insight_themes: "Insights: themes",
	insight_effectiveness: "Insights: effectiveness",
	insight_patterns: "Insights: patterns",
	report: "Reports",
};

function friendlyFeatureLabel(feature: string): string {
	if (FEATURE_LABELS[feature]) return FEATURE_LABELS[feature];
	return feature
		.replace(/[._-]+/g, " ")
		.replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatTokens(n: number): string {
	if (n >= 1_000_000) {
		const v = n / 1_000_000;
		return `${Number.isInteger(v) ? v : v.toFixed(1)}M`;
	}
	if (n >= 1_000) {
		const v = n / 1_000;
		return `${Number.isInteger(v) ? v : v.toFixed(1)}K`;
	}
	return `${n}`;
}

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

	const [entitlements, subscription, tiers] = await Promise.all([
		getEntitlements(user.id),
		prisma.subscription.findUnique({ where: { profileId }, include: { tier: true } }),
		prisma.priceTier.findMany({
			where: { active: true },
			orderBy: { unitAmountCents: "asc" },
			select: { id: true, name: true, unitAmountCents: true, credits: true },
		}),
	]);

	// Has a real Stripe subscription (vs. e.g. a signup that hasn't been
	// enrolled yet) — this page is specifically about subscription/billing
	// state, so it derives its own check from the already-fetched
	// `subscription` row rather than the removed `Entitlements.paid` (which
	// used to conflate "has a subscription" with "can use paid features" —
	// there's no such feature gate anymore, see #113).
	const hasSubscription = !!subscription;

	// Grouped by cost, not tokens — cost is what usage is billed against in
	// provider terms, so a breakdown in tokens would rank the cheap features
	// above the expensive ones and not add up to what the credits card shows.
	const usageByFeature =
		hasSubscription && entitlements.periodStart && entitlements.periodEnd
			? await prisma.llmUsage.groupBy({
					by: ["feature"],
					_sum: { costMicroUsd: true, totalTokens: true },
					where: {
						profileId,
						createdAt: { gte: entitlements.periodStart, lt: entitlements.periodEnd },
					},
				})
			: [];

	const tierCredits = subscription?.tier.credits ?? 0;
	const creditsPercent =
		tierCredits > 0 ? Math.min(100, Math.round((entitlements.creditsBalance / tierCredits) * 100)) : 0;

	return (
		<div className="flex flex-col">
			<CheckoutUpgradeToast />
			<PageHeader>
				<PageHeader.Breadcrumb>
					<PageHeader.Brand>
						<Link href="/you"><WordMark>{APP_NAME}</WordMark></Link>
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
									render={<Link href="/you" />}
									className="text-accent-foreground/70 hover:text-accent-foreground"
								>
									You
								</BreadcrumbLink>
							</BreadcrumbItem>
							<BreadcrumbSeparator className="text-accent-foreground/50" />
							<BreadcrumbItem>
								<BreadcrumbPage className="text-accent-foreground">
									Billing
								</BreadcrumbPage>
							</BreadcrumbItem>
						</BreadcrumbList>
					</Breadcrumb>
					<PageHeader.BreadcrumbActions>
						<HeaderNav loggedIn />
					</PageHeader.BreadcrumbActions>
				</PageHeader.Breadcrumb>

				<PageHeader.Body>
					<PageHeader.Main>
						<PageHeader.Title>Billing</PageHeader.Title>
						<PageHeader.Description>
							{hasSubscription
								? `Your subscription (${subscription?.tier.name ?? "—"}) and credits this period.`
								: "You're on the Free plan — one-shot technique help. Upgrade to unlock memory, mood tracking, session history, AI insights, and in-app chat."}
						</PageHeader.Description>
					</PageHeader.Main>
				</PageHeader.Body>
			</PageHeader>

			<div className="mx-auto flex w-full max-w-7xl flex-col gap-10 px-4 py-12 sm:py-16">

				{!hasSubscription ? (
					<section className="mx-auto flex w-full max-w-md flex-col gap-6">
						<UpgradeCard tiers={tiers} currentTierId={null} returnPath="/you/billing" />
					</section>
				) : (
					<>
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

						{subscription && (
							<section className="flex flex-col gap-4">
								<Heading>Subscription</Heading>
								<Card>
									<CardHeader>
										<CardDescription>Status</CardDescription>
										<CardTitle className="text-lg font-medium capitalize">
											{entitlements.status ?? "unknown"} — {subscription.tier.name}
										</CardTitle>
									</CardHeader>
									{entitlements.periodEnd && (
										<CardContent className="text-sm text-muted-foreground">
											{subscription.cancelAtPeriodEnd
												? `Cancels at the end of the current period, on ${formatDate(entitlements.periodEnd)}.`
												: `Renews on ${formatDate(entitlements.periodEnd)}.`}
										</CardContent>
									)}
								</Card>
								<ManageSubscriptionButton className="self-start" />
							</section>
						)}

						<section className="flex flex-col gap-4">
							<Heading>Credits this period</Heading>
							<Card>
								<CardHeader>
									<CardDescription>Credits remaining</CardDescription>
									<CardTitle className="text-lg font-medium tabular-nums">
										{entitlements.creditsBalance} / {tierCredits}
									</CardTitle>
								</CardHeader>
								<CardContent className="flex flex-col gap-4">
									<div className="h-3 w-full border-2 border-border bg-secondary">
										<div
											className="h-full bg-primary transition-[width]"
											style={{ width: `${creditsPercent}%` }}
										/>
									</div>
									<p className="text-sm text-muted-foreground text-balance">
										Your plan includes {tierCredits} credits/month. Credits top back up to
										that amount every renewal — unused credits don&rsquo;t roll over.
									</p>
									{usageByFeature.length > 0 && (
										<ul className="flex flex-col gap-2 text-sm">
											{usageByFeature
												.filter((row) => (row._sum?.costMicroUsd ?? 0) > 0)
												.sort(
													(a, b) =>
														(b._sum?.costMicroUsd ?? 0) - (a._sum?.costMicroUsd ?? 0)
												)
												.map((row) => (
													<li
														key={row.feature}
														className="flex items-center justify-between gap-4"
													>
														<span className="text-muted-foreground">
															{friendlyFeatureLabel(row.feature)}
														</span>
														<span className="tabular-nums text-muted-foreground">
															{formatTokens(row._sum?.totalTokens ?? 0)} tokens
														</span>
													</li>
												))}
										</ul>
									)}
								</CardContent>
							</Card>
						</section>

						<section className="mx-auto flex w-full max-w-md flex-col gap-4">
							<Heading>Switch plan</Heading>
							<UpgradeCard
								tiers={tiers}
								currentTierId={subscription?.tierId ?? null}
								returnPath="/you/billing"
							/>
						</section>
					</>
				)}
			</div>
		</div>
	);
}
