import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { CheckCircle2 } from "lucide-react";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { getEntitlements, isFreePaidTierUser, reconcileCheckoutSession } from "@repo/billing";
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
import { PageHeader } from "@repo/ui/components/page-header";
import { WordMark } from "@repo/ui/components/word-mark";
import { HeaderNav } from "../../header-nav";
import { auth } from "@/lib/auth";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { formatCents, formatUsageUsd } from "@repo/billing/plans";
import {
	INCLUDED_USAGE_LABEL,
	OVERAGE_PRICE_LABEL,
	PAID_FEATURES,
	PAID_PLAN_NAME,
	PAID_PLAN_PRICE_USD,
} from "@/lib/pricing";
import { CheckoutButton } from "../../checkout-button";
import { FeatureList } from "../../feature-list";
import { ManageSubscriptionButton } from "./manage-subscription-button";
import { OverageToggle } from "./overage-toggle";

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

export default async function BillingPage({
	searchParams,
}: {
	searchParams: Promise<{ checkout?: string; session_id?: string }>;
}) {
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	if (!session) {
		redirect(signInUrl(h.get(PATHNAME_HEADER)));
	}
	const user = session.user;
	const { checkout, session_id: checkoutSessionId } = await searchParams;

	const profileId = await resolveProfileId(user.id);

	// Returning from Checkout: sync straight from the Checkout Session rather
	// than waiting on the webhook. Usually the webhook has already landed and
	// this is a no-op that just confirms it — but it's the only recovery path
	// if that webhook was dropped, which otherwise leaves someone staring at a
	// Free plan they've just paid for. Best-effort: a failure here must not
	// break the page, since the webhook remains the primary mechanism.
	if (checkout === "success" && checkoutSessionId) {
		try {
			await reconcileCheckoutSession(checkoutSessionId, profileId);
		} catch (err) {
			console.error("[billing] failed to reconcile checkout session", err);
		}
	}

	const [entitlements, subscription, hasFreePaidTier] = await Promise.all([
		getEntitlements(user.id),
		prisma.subscription.findUnique({ where: { profileId } }),
		isFreePaidTierUser(user.id),
	]);

	// Grouped by cost, not tokens — cost is what the allowance is spent in, so
	// a breakdown in tokens would rank the cheap features above the expensive
	// ones and not add up to the number in the card above it.
	const usageByFeature =
		entitlements.paid && entitlements.periodStart && entitlements.periodEnd
			? await prisma.llmUsage.groupBy({
					by: ["feature"],
					_sum: { costMicroUsd: true, totalTokens: true },
					where: {
						profileId,
						createdAt: { gte: entitlements.periodStart, lt: entitlements.periodEnd },
					},
				})
			: [];

	const usagePercent =
		entitlements.includedUsageMicroUsd > 0
			? Math.min(
					100,
					Math.round(
						(entitlements.usedUsageMicroUsd / entitlements.includedUsageMicroUsd) * 100
					)
				)
			: 0;

	return (
		<div className="flex flex-col">
			<PageHeader>
				<PageHeader.Breadcrumb>
					<PageHeader.Brand>
						<Link href="/you"><WordMark>Atarasia</WordMark></Link>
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
							{entitlements.paid
								? `Your subscription (${PAID_PLAN_NAME}), usage this period, and overage settings.`
								: "You're on the Free plan — one-shot technique help. Upgrade to unlock memory, mood tracking, session history, AI insights, and in-app chat."}
						</PageHeader.Description>
					</PageHeader.Main>
				</PageHeader.Body>
			</PageHeader>

			<div className="mx-auto flex w-full max-w-3xl flex-col gap-10 px-4 py-12 sm:py-16">
				{checkout === "success" && (
					<div className="flex items-start gap-3 border-2 border-success bg-success/10 p-4 text-sm text-foreground">
						<CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
						<p className="text-balance">
							{entitlements.paid
								? "Thanks for subscribing \u2014 your subscription is active and everything below is up to date."
								: "Thanks for subscribing. Your subscription can take a few seconds to activate while we hear back from Stripe \u2014 if the status or usage below still looks like the Free plan, refresh in a moment."}
						</p>
					</div>
				)}

				{!entitlements.paid ? (
					<section className="flex flex-col gap-6 border-2 border-primary bg-primary/5 p-6 shadow-md sm:p-8">
						<div className="flex flex-col gap-1">
							<h2 className="text-2xl font-semibold">
								Upgrade — {PAID_PLAN_NAME}
							</h2>
							<p className="text-muted-foreground text-balance">
								${PAID_PLAN_PRICE_USD}/month &middot; includes{" "}
								{INCLUDED_USAGE_LABEL} &middot; optional overage{" "}
								{OVERAGE_PRICE_LABEL}, off by default
							</p>
						</div>
						<FeatureList features={PAID_FEATURES} />
						<CheckoutButton />
					</section>
				) : (
					<>
						{hasFreePaidTier && (
							<section className="flex flex-col gap-4">
								<h2 className="text-2xl font-semibold">Access</h2>
								<Card>
									<CardHeader>
										<CardDescription>Status</CardDescription>
										<CardTitle className="text-lg font-medium">
											Free paid tier access
										</CardTitle>
									</CardHeader>
									<CardContent className="text-sm text-muted-foreground">
										This account has been granted free access to our paid
										features, including the same {INCLUDED_USAGE_LABEL} of AI
										usage each month.
										{entitlements.periodEnd && (
											<> Resets on {formatDate(entitlements.periodEnd)}.</>
										)}
									</CardContent>
								</Card>
							</section>
						)}

						{subscription && (
							<section className="flex flex-col gap-4">
								<h2 className="text-2xl font-semibold">Subscription</h2>
								<Card>
									<CardHeader>
										<CardDescription>Status</CardDescription>
										<CardTitle className="text-lg font-medium capitalize">
											{entitlements.status ?? "unknown"}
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
							<h2 className="text-2xl font-semibold">Usage this period</h2>
							<Card>
								<CardHeader>
									<CardDescription>Included AI usage</CardDescription>
									<CardTitle className="text-lg font-medium tabular-nums">
										{formatUsageUsd(entitlements.usedUsageMicroUsd)} /{" "}
										{formatUsageUsd(entitlements.includedUsageMicroUsd)}
									</CardTitle>
								</CardHeader>
								<CardContent className="flex flex-col gap-4">
									<div className="h-3 w-full border-2 border-border bg-secondary">
										<div
											className="h-full bg-primary transition-[width]"
											style={{ width: `${usagePercent}%` }}
										/>
									</div>
									<p className="text-sm text-muted-foreground text-balance">
										Your ${PAID_PLAN_PRICE_USD}/month includes{" "}
										{formatUsageUsd(entitlements.includedUsageMicroUsd)} of AI usage,
										charged at what the models themselves cost. A short chat exchange
										is a fraction of a cent; a monthly report is a little more.
										{entitlements.usageCapMicroUsd !== null && (
											<>
												{" "}
												Extra usage is on, so this period can run to{" "}
												{formatUsageUsd(entitlements.usageCapMicroUsd)} of usage — a bill
												of at most {formatCents(entitlements.maxPeriodChargeCents)}.
											</>
										)}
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
														<span className="tabular-nums">
															{formatUsageUsd(row._sum?.costMicroUsd ?? 0)}
															<span className="ml-2 text-muted-foreground">
																{formatTokens(row._sum?.totalTokens ?? 0)} tokens
															</span>
														</span>
													</li>
												))}
										</ul>
									)}
								</CardContent>
							</Card>
						</section>

						{/* Overage is a Stripe-billed concept, so it only applies to a
						    real subscription. A comped account has no BillingAccount for
						    the toggle to write to — it's simply capped at the included
						    allowance. */}
						{subscription && (
							<section className="flex flex-col gap-4">
								<h2 className="text-2xl font-semibold">Overage</h2>
								<Card>
									<CardHeader>
										<CardDescription className="text-balance">
											Off by default: when your included {INCLUDED_USAGE_LABEL} runs
											out, AI features pause until the period resets and you pay
											nothing more. Turn it on and you choose a limit for extra spend
											— usage past the allowance bills at {OVERAGE_PRICE_LABEL}, and
											stops at the limit you set. Turning it off later stops further
											extra usage, but anything already used this period is still
											billed.
										</CardDescription>
									</CardHeader>
									<CardContent>
										<OverageToggle
											initialOptIn={entitlements.overageOptIn}
											initialCapCents={entitlements.overageCapCents}
										/>
									</CardContent>
								</Card>
							</section>
						)}
					</>
				)}
			</div>
		</div>
	);
}
