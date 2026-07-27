/**
 * Copy + structured feature data for the Free vs paid plan comparison,
 * shared between the public /pricing page and the /you/billing upsell
 * (kept here, not in the pages, so the two stay in sync automatically).
 *
 * Which column each row lands in is derived from the billing feature
 * registry (`@repo/billing/features` — imported as a pure subpath so no
 * server-only code reaches the client bundle). Flip a feature's tier in
 * `FEATURE_TIER` there and it moves between the Free and paid ("With
 * Insights") columns here automatically, in lockstep with the actual gate.
 */
import { type Feature, featureTier } from "@repo/billing/features";
import {
	INCLUDED_USAGE_MICRO_USD,
	OVERAGE_USD_PER_USD_OF_USAGE,
	formatUsageUsd,
} from "@repo/billing/plans";
import { ARTICLES, LEARN_SLUGS } from "./learn";

export const PAID_PLAN_NAME = "With Insights";
export const PAID_PLAN_PRICE_USD = 9;

/**
 * What the plan includes, and what more costs — both derived from
 * @repo/billing's plan constants rather than written out, so the copy can't
 * claim an allowance the gate doesn't enforce.
 *
 * The allowance is a budget of AI usage measured at what the models cost us,
 * not a token count: usage burns it at the rate of whichever model served the
 * request. Tokens were the old unit and made a worse promise — the same "2M
 * tokens" bought 90x more real work on a cheap model than an expensive one,
 * with no way for anyone to tell which they were getting.
 */
export const INCLUDED_USAGE_LABEL = `${formatUsageUsd(INCLUDED_USAGE_MICRO_USD)} of AI usage/month`;
export const OVERAGE_PRICE_LABEL = `$${OVERAGE_USD_PER_USD_OF_USAGE.toFixed(2)} per additional $1 of AI usage`;

export type PricingFeature = {
	label: string;
	/** /learn slugs (see lib/learn.ts) that explain this feature in depth. */
	learnSlugs?: string[];
	/** When set, this row's Free/Paid column is derived from the feature
	 *  registry rather than being hard-coded. */
	feature?: Feature;
};

/**
 * Every comparison row, tied to a registry `feature`, in **priority order**
 * (most important first). This one order drives both pages: the startpage
 * shows the top few per column with an "…and more" link, and /pricing lists
 * them all. One feature per row — never combine features into a single
 * bullet. Multiple rows may share a feature (e.g. the three insight rows all
 * map to `deepInsights`) so they move between columns together.
 */
const FEATURE_ROWS: (PricingFeature & { feature: Feature })[] = [
	{ feature: "techniques", label: "Full techniques library, guided through Claude" },
	{
		feature: "deepInsights",
		label: "AI insights: themes & emotional trajectory",
		learnSlugs: LEARN_SLUGS.themes,
	},
	{
		feature: "deepInsights",
		label: "AI insights: technique effectiveness",
		learnSlugs: LEARN_SLUGS.effectiveness,
	},
	{
		feature: "deepInsights",
		label: "AI insights: patterns, triggers & goals",
		learnSlugs: LEARN_SLUGS.patterns,
	},
	{ feature: "inAppChat", label: "In-app AI chat — no Claude needed" },
	{
		feature: "progressReports",
		label: "Weekly & monthly email progress reports",
		learnSlugs: LEARN_SLUGS.report,
	},
	{ feature: "memory", label: "Persistent memory — Claude recalls your past conversations" },
	{ feature: "checkins", label: "Mood check-ins & tracking over time" },
	{ feature: "sessionHistory", label: "Session history you can browse and revisit" },
	{ feature: "sessionAnalysis", label: "Session analysis: technique & mood breakdown with trends" },
	{
		feature: "goalTracking",
		label: "Goal tracking over time",
		learnSlugs: LEARN_SLUGS.patterns,
	},
];

export const FREE_FEATURES: PricingFeature[] = FEATURE_ROWS.filter(
	(row) => featureTier(row.feature) === "free",
);

export const PAID_FEATURES: PricingFeature[] = [
	{ label: "Everything in Free, including the Claude connection" },
	...FEATURE_ROWS.filter((row) => featureTier(row.feature) === "paid"),
];

/** Resolves a feature's learnSlugs to the /learn article titles, for
 * rendering "Learn more" links next to a feature row. */
export function learnLinksFor(feature: PricingFeature): { slug: string; title: string }[] {
	if (!feature.learnSlugs) return [];
	return feature.learnSlugs
		.map((slug) => {
			const article = ARTICLES.find((a) => a.slug === slug);
			return article ? { slug, title: article.title } : null;
		})
		.filter((v): v is { slug: string; title: string } => v !== null);
}
