/**
 * Copy + structured feature data for the pricing page(s) and the
 * /you/billing upgrade card (kept here, not in the pages, so all three stay
 * in sync automatically).
 *
 * There is no free/paid feature split anymore (see issue #113 — "Remove
 * gated-feature tiering"): every signed-up user, on the $0 tier or any paid
 * tier, gets every feature below. The only thing that differs between tiers
 * is how many AI credits/month they include (`PriceTier.credits` in the
 * database — see `apps/web/app/you/billing/page.tsx` and
 * `UpgradeCard`, which read the tier catalog directly rather than a
 * constant here). `ALL_FEATURES` is therefore a single list, not two
 * columns; `FREE_FEATURES`/`PAID_FEATURES` are kept as aliases of it so
 * existing call sites (which render "this column's features") don't need
 * individual rewrites — both columns now correctly show the same list.
 */
import { ARTICLES, LEARN_SLUGS } from "./learn";

export const PAID_PLAN_NAME = "With Insights";
/**
 * Legacy single-price figure from the pre-credits-migration flat-rate plan.
 * The product now sells multiple paid tiers at different prices (see the
 * `PriceTier` table, surfaced via `UpgradeCard`) — this constant is stale as
 * "the" price and is kept only for copy that hasn't been migrated to the
 * real tier catalog yet (e.g. admin margin estimates). Prefer fetching
 * `PriceTier` rows over this constant in new code.
 */
export const PAID_PLAN_PRICE_USD = 1.99;

export type PricingFeature = {
	label: string;
	/** /learn slugs (see lib/learn.ts) that explain this feature in depth. */
	learnSlugs?: string[];
};

/**
 * Every feature, in **priority order** (most important first) — every user
 * gets all of them, so there's one list rather than a free/paid split. This
 * order drives both pricing surfaces: the homepage teaser shows the top few
 * with an "…and more" link, and /pricing lists them all. One feature per
 * row — never combine features into a single bullet.
 */
export const ALL_FEATURES: PricingFeature[] = [
	{ label: "Full techniques library, guided through Claude" },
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
	{ label: "In-app AI chat — no Claude needed" },
	{
		label: "Weekly & monthly email progress reports",
		learnSlugs: LEARN_SLUGS.report,
	},
	{ label: "Persistent memory — Claude recalls your past conversations" },
	{ label: "Mood check-ins & tracking over time" },
	{ label: "Session history you can browse and revisit" },
	{ label: "Session analysis: technique & mood breakdown with trends" },
	{
		label: "Goal tracking over time",
		learnSlugs: LEARN_SLUGS.patterns,
	},
];

/** @deprecated Alias of `ALL_FEATURES` — there's no free-only feature subset
 * anymore, kept so existing "Free column" call sites still render the full,
 * correct feature list without an individual rewrite. */
export const FREE_FEATURES: PricingFeature[] = ALL_FEATURES;
/** @deprecated Alias of `ALL_FEATURES` — see `FREE_FEATURES`. */
export const PAID_FEATURES: PricingFeature[] = ALL_FEATURES;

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
