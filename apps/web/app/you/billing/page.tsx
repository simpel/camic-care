import { APP_NAME } from "@/lib/app-name";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { getEntitlements, isFreePaidTierUser } from "@repo/billing";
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
import { checkoutUrl } from "@/lib/checkout-url";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { formatUsageUsd } from "@repo/billing/plans";
import {
	INCLUDED_USAGE_LABEL,
	PAID_FEATURES,
	PAID_PLAN_NAME,
	PAID_PLAN_PRICE_USD,
} from "@/lib/pricing";
import { CheckoutButton } from "../../../src/components/checkout-button";
import { CheckoutUpgradeToast } from "../../../src/components/checkout-upgrade-toast";
import { FeatureList } from "../../../src/components/feature-list";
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
							{entitlements.paid
								? `Your subscription (${PAID_PLAN_NAME}) and usage this period.`
								: "You're on the Free plan — one-shot technique help. Upgrade to unlock memory, mood tracking, session history, AI insights, and in-app chat."}
						</PageHeader.Description>
					</PageHeader.Main>
				</PageHeader.Body>
			</PageHeader>

			<div className="mx-auto flex w-full max-w-7xl flex-col gap-10 px-4 py-12 sm:py-16">

				{!entitlements.paid ? (
					<section className="flex flex-col gap-6 border-2 border-primary bg-primary/5 p-6 shadow-md sm:p-8">
						<div className="flex flex-col gap-1">
							<Heading>
								Upgrade — {PAID_PLAN_NAME}
							</Heading>
							<p className="text-muted-foreground text-balance">
								${PAID_PLAN_PRICE_USD}/month &middot; includes {INCLUDED_USAGE_LABEL}
							</p>
						</div>
						<FeatureList features={PAID_FEATURES} />
						{user.isAnonymous ? (
							<p className="text-sm text-muted-foreground text-balance">
								You&rsquo;re using a guest session right now &mdash; create a full
								account first, then subscribe.
							</p>
						) : (
							<CheckoutButton href={checkoutUrl(profileId, user.email, "/you/billing")} />
						)}
					</section>
				) : (
					<>
						{entitlements.status === "past_due" && (
							<div className="flex items-start gap-3 border-2 border-destructive bg-destructive/10 p-4 text-sm text-foreground">
								<AlertTriangle className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
								<div className="flex flex-col gap-2">
									<p className="text-balance">
										Your last payment failed. Update your payment method to keep{" "}
										{PAID_PLAN_NAME} — access continues for now, but will pause if
										this isn&rsquo;t resolved soon.
									</p>
									<ManageSubscriptionButton className="self-start" />
								</div>
							</div>
						)}

						{hasFreePaidTier && (
							<section className="flex flex-col gap-4">
								<Heading>Access</Heading>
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
								<Heading>Subscription</Heading>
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
							<Heading>Usage this period</Heading>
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
					</>
				)}
			</div>
		</div>
	);
}
