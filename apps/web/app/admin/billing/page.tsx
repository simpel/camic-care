import Link from "next/link";
import type { Metadata } from "next";
import { cookies } from "next/headers";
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
import { StatTile } from "@repo/ui/components/stat-tile";
import { LlmCostPanel } from "@/src/features/admin/billing/llm-cost-panel";
import { MarginPanel } from "@/src/features/admin/billing/margin-panel";
import { SyncCatalogButton } from "@/src/features/admin/billing/sync-catalog-button";
import { getBillingOverview } from "@/src/features/admin/billing/tier-overview";
import {
	getStatsPeriodRange,
	parseStatsPeriod,
	STATS_PERIOD_COOKIE,
	STATS_PERIOD_LABELS,
} from "@/lib/stats-period";

export const metadata: Metadata = {
	title: "Admin: Billing",
};

export default async function AdminBillingPage() {
	const cookieStore = await cookies();
	const period = parseStatsPeriod(cookieStore.get(STATS_PERIOD_COOKIE)?.value);
	const range = getStatsPeriodRange(period);
	const { stats, tiers, packs } = await getBillingOverview(range);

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
								Billing
							</BreadcrumbPage>
						</BreadcrumbItem>
					</BreadcrumbList>
				</Breadcrumb>
			</BreadcrumbPortal>

			<PageIntro className="pt-0 px-0 pb-6">
				<PageIntro.Main>
					<PageIntro.Eyebrow>Admin</PageIntro.Eyebrow>
					<div className="flex w-full flex-wrap items-center justify-between gap-4">
						<PageIntro.Title>Billing</PageIntro.Title>
						<PageIntro.Actions>
							<SyncCatalogButton />
						</PageIntro.Actions>
					</div>
					<PageIntro.Description>
						Credit tiers, AI usage cost, and margin, sold via Stripe Checkout.
					</PageIntro.Description>
				</PageIntro.Main>
			</PageIntro>

			<div className="flex w-full flex-col gap-6">
				<Section>
					<Section.Heading>Overview</Section.Heading>
					<Section.Intro>
						Trends compare against the prior {STATS_PERIOD_LABELS[period]}{" "}
						period. MRR is prorated to the selected window; top-up income is
						actual purchases in-window.
					</Section.Intro>
					<Section.Content>
						<div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:grid-cols-5">
							{stats.map((stat) => (
								<StatTile
									key={stat.label}
									label={stat.label}
									value={stat.value}
									format={stat.format}
									trend={stat.trend}
								/>
							))}
						</div>
					</Section.Content>
				</Section>

				<Section>
					<Section.Heading>Subscriptions</Section.Heading>
					<Section.Content>
						<div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
							{tiers.map((tier) => (
								<StatTile key={tier.id} label={tier.label} value={tier.customers} />
							))}
						</div>
					</Section.Content>
				</Section>

				<Section>
					<Section.Heading>Top-ups</Section.Heading>
					<Section.Intro>Lifetime purchases per credit pack.</Section.Intro>
					<Section.Content>
						<div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
							{packs.map((pack) => (
								<StatTile key={pack.id} label={pack.label} value={pack.purchases} />
							))}
						</div>
					</Section.Content>
				</Section>

				<Section>
					<Section.Heading>AI costs</Section.Heading>
					<Section.Content>
						<LlmCostPanel range={{ from: range.from, to: range.to }} />
					</Section.Content>
				</Section>

				<Section>
					<Section.Heading>Realized margin</Section.Heading>
					<Section.Intro>
						What was actually charged vs. actual modeled cost, per feature and per preset — reflects
						each call&rsquo;s margin at the time, not a preset&rsquo;s currently configured margin.
					</Section.Intro>
					<Section.Content>
						<MarginPanel range={{ from: range.from, to: range.to }} />
					</Section.Content>
				</Section>
			</div>
		</div>
	);
}
