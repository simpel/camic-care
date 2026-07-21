/**
 * Copy + structured feature data for the Free vs Deep Analytics comparison,
 * shared between the public /pricing page and the /dashboard/billing upsell
 * (kept here, not in the pages, so the two stay in sync automatically).
 */
import { ARTICLES, LEARN_SLUGS } from "./learn";

export const PAID_PLAN_NAME = "Deep Analytics";
export const PAID_PLAN_PRICE_USD = 9;

/** Mirrors packages/billing/src/plans.ts INCLUDED_TOKENS_PER_PERIOD — kept
 * as a display string here since the page only needs it for copy. */
export const INCLUDED_TOKENS_LABEL = "2,000,000 LLM tokens/month";
export const OVERAGE_PRICE_LABEL = "$5 per additional 1M tokens";

export type PricingFeature = {
	label: string;
	/** /learn slugs (see lib/learn.ts) that explain this feature in depth. */
	learnSlugs?: string[];
};

export const FREE_FEATURES: PricingFeature[] = [
	{ label: "Talk through techniques with Claude, free forever" },
	{ label: "Sessions, techniques and mood history, collected automatically" },
	{ label: "Full techniques library" },
	{ label: "Mood check-ins" },
	{ label: "SQL-based session analysis" },
];

export const PAID_FEATURES: PricingFeature[] = [
	{ label: "Everything in Free" },
	{
		label: "AI insights: themes & emotional trajectory",
		learnSlugs: LEARN_SLUGS.themes,
	},
	{
		label: "AI insights: technique effectiveness",
		learnSlugs: LEARN_SLUGS.effectiveness,
	},
	{
		label: "AI insights: patterns, triggers & goals",
		learnSlugs: LEARN_SLUGS.patterns,
	},
	{ label: "In-app AI chat" },
	{
		label: "Weekly & monthly email progress reports",
		learnSlugs: LEARN_SLUGS.report,
	},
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
