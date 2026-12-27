import type { Format } from "@number-flow/react";
import { PAID_STATUSES } from "@repo/billing";
import { getUsageCostSummary } from "@repo/db/queries";
import { prisma } from "@repo/db";
import type { StatTrend } from "@repo/ui/components/stat-tile";
import { computeTrend, type StatsPeriodRange } from "@/lib/stats-period";

function formatUsd(dollars: number): string {
	return `$${dollars.toFixed(2)}`;
}

const USD_FORMAT: Format = { style: "currency", currency: "USD" };

export type BillingStat = {
	label: string;
	value: number;
	/** Intl.NumberFormat options for NumberFlow — omitted for plain counts. */
	format?: Format;
	trend: StatTrend;
};

export type BillingTierStat = {
	id: string;
	label: string;
	customers: number;
};

export type BillingPackStat = {
	id: string;
	label: string;
	purchases: number;
};

export type BillingOverview = {
	stats: BillingStat[];
	tiers: BillingTierStat[];
	packs: BillingPackStat[];
};

/**
 * Period-scoped revenue/cost/margin overview, plus each plan tier's current
 * active-customer count — the two pieces of `/admin/billing`'s "Overview" and
 * "Subscriptions" sections. Uses the same trend mechanic as
 * `/admin/usage` (current window vs. the immediately preceding one of
 * the same length).
 *
 * Subscription revenue has no per-payment history to sum locally (Stripe
 * invoices aren't mirrored) — it's MRR (active subscriptions × their tier
 * price) prorated to the selected window's length. Top-up income is real
 * per-purchase history (`CreditPackPurchase`), summed directly over the
 * window rather than prorated, and is reported as its own stat and folded
 * into margin, but not into the "MRR" stat itself.
 */
export async function getBillingOverview(range: StatsPeriodRange): Promise<BillingOverview> {
	const { from, to, prevFrom, prevTo } = range;

	const [tiers, countsNow, countsBefore, costNow, costPrev, topupNow, topupBefore, packs, packCounts] =
		await Promise.all([
		// Only currently-sellable tiers — an archived price should disappear
		// from the page the moment it's archived in Stripe, same as it drops
		// off the Checkout tier picker. A zero-subscriber *active* tier still
		// shows (that's useful signal); an archived one, subscribers or not,
		// is no longer something this page is about.
		prisma.priceTier.findMany({
			where: { active: true },
			orderBy: { unitAmountCents: "asc" },
		}),
		prisma.subscription.groupBy({
			by: ["tierId"] as const,
			where: { status: { in: [...PAID_STATUSES] } },
			_count: { _all: true },
		}),
		prisma.subscription.groupBy({
			by: ["tierId"] as const,
			where: { status: { in: [...PAID_STATUSES] }, createdAt: { lt: from } },
			_count: { _all: true },
		}),
		getUsageCostSummary({ from, to }),
		getUsageCostSummary({ from: prevFrom, to: prevTo }),
		prisma.creditPackPurchase.aggregate({
			where: { createdAt: { gte: from, lt: to } },
			_sum: { amountCents: true },
		}),
		prisma.creditPackPurchase.aggregate({
			where: { createdAt: { gte: prevFrom, lt: prevTo } },
			_sum: { amountCents: true },
		}),
		// Same "currently sellable" framing as `tiers` above — an archived pack
		// still shows if it has purchase history, same reasoning as a
		// zero-subscriber active tier still showing.
		prisma.creditPack.findMany({ where: { active: true }, orderBy: { unitAmountCents: "asc" } }),
		// Lifetime purchase counts, not period-scoped — this segment answers
		// "how many people have bought each pack, ever," same as the
		// subscriptions segment's `customers` is a current snapshot rather than
		// a window count.
		prisma.creditPackPurchase.groupBy({
			by: ["creditPackId"] as const,
			_count: { _all: true },
		}),
	]);

	const countNowByTier = new Map(countsNow.map((row) => [row.tierId, row._count._all]));
	const countBeforeByTier = new Map(countsBefore.map((row) => [row.tierId, row._count._all]));

	const tierStats: BillingTierStat[] = tiers.map((tier) => {
		const priceUsd = tier.unitAmountCents / 100;
		return {
			id: tier.id,
			// The synced description (a Price nickname, e.g. "200 Credits /
			// month") is what actually distinguishes tiers — `name` is the
			// shared Stripe Product name and reads the same for every row.
			// Falls back to price when a tier hasn't been re-synced since the
			// nickname fix (see catalog-sync.ts).
			label: tier.description ?? (priceUsd === 0 ? "Free" : `${formatUsd(priceUsd)}/mo`),
			customers: countNowByTier.get(tier.id) ?? 0,
		};
	});

	const mrrNowUsd = tiers.reduce(
		(sum, tier) => sum + (tier.unitAmountCents / 100) * (countNowByTier.get(tier.id) ?? 0),
		0,
	);
	const mrrBeforeUsd = tiers.reduce(
		(sum, tier) => sum + (tier.unitAmountCents / 100) * (countBeforeByTier.get(tier.id) ?? 0),
		0,
	);

	const purchaseCountByPack = new Map(packCounts.map((row) => [row.creditPackId, row._count._all]));

	const packStats: BillingPackStat[] = packs.map((pack) => ({
		id: pack.id,
		// Same fallback shape as `tierStats.label` above — description is the
		// synced Price nickname distinguishing packs (name is the shared
		// Product name), falling back to a price-derived label.
		label: pack.description ?? `${formatUsd(pack.unitAmountCents / 100)} — ${pack.credits} credits`,
		purchases: purchaseCountByPack.get(pack.id) ?? 0,
	}));

	const customersNow = tierStats.reduce((sum, row) => sum + row.customers, 0);
	const customersBefore = [...countBeforeByTier.values()].reduce((sum, n) => sum + n, 0);

	// Prorate MRR to the selected window so it's comparable to the window's AI
	// cost — `1d`/`7d` windows would otherwise dwarf cost with a full month of
	// revenue. `ytd`/`12m` compare a full year, so months-elapsed is the right
	// divisor there instead of a 30-day one.
	const periodDays = (to.getTime() - from.getTime()) / (24 * 60 * 60 * 1000);
	const monthsInPeriod = periodDays / 30;
	const revenueNowUsd = mrrNowUsd * monthsInPeriod;
	const revenueBeforeUsd = mrrBeforeUsd * monthsInPeriod;

	const costNowUsd = costNow.costMicroUsd / 1_000_000;
	const costBeforeUsd = costPrev.costMicroUsd / 1_000_000;

	// Actual cash, not prorated like MRR — a top-up is a one-off charge that
	// lands fully in whichever window it happened in.
	const topupNowUsd = (topupNow._sum.amountCents ?? 0) / 100;
	const topupBeforeUsd = (topupBefore._sum.amountCents ?? 0) / 100;

	const marginNowUsd = revenueNowUsd + topupNowUsd - costNowUsd;
	const marginBeforeUsd = revenueBeforeUsd + topupBeforeUsd - costBeforeUsd;

	const stats: BillingStat[] = [
		{
			label: "Paid customers",
			value: customersNow,
			trend: computeTrend(customersNow, customersBefore),
		},
		{
			label: "MRR",
			value: mrrNowUsd,
			format: USD_FORMAT,
			trend: computeTrend(mrrNowUsd, mrrBeforeUsd),
		},
		{
			label: "Top-up income",
			value: topupNowUsd,
			format: USD_FORMAT,
			trend: computeTrend(topupNowUsd, topupBeforeUsd),
		},
		{
			label: "AI cost",
			value: costNowUsd,
			format: USD_FORMAT,
			trend: computeTrend(costNowUsd, costBeforeUsd),
		},
		{
			label: "Margin",
			value: marginNowUsd,
			format: USD_FORMAT,
			trend: computeTrend(marginNowUsd, marginBeforeUsd),
		},
	];

	return { stats, tiers: tierStats, packs: packStats };
}
