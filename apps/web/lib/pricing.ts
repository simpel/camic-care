/**
 * Copy + structured feature data for the /profile/billing upgrade card
 * (kept here, not in the page, in case another surface needs the same list).
 *
 * There is no free/paid feature split anymore (see issue #113 — "Remove
 * gated-feature tiering"): every signed-up user, on the $0 tier or any paid
 * tier, gets every feature below. The only thing that differs between tiers
 * is how many AI credits/month they include (`PriceTier.credits` in the
 * database — see `apps/web/app/profile/billing/page.tsx` and
 * `UpgradeCard`, which read the tier catalog directly rather than a
 * constant here). `ALL_FEATURES` is therefore a single list, not two
 * columns; `FREE_FEATURES`/`PAID_FEATURES` are kept as aliases of it so
 * existing call sites (which render "this column's features") don't need
 * individual rewrites — both columns now correctly show the same list.
 */
import { LEARN_SLUGS } from "./learn";

export type PricingFeature = {
	label: string;
	/** /learn slugs (see lib/learn.ts) that explain this feature in depth. */
	learnSlugs?: string[];
};

/**
 * Every feature, in **priority order** (most important first) — every user
 * gets all of them, so there's one list rather than a free/paid split. One
 * feature per row — never combine features into a single bullet.
 */
export const ALL_FEATURES: PricingFeature[] = [
	{ label: "Full techniques library with step-by-step guidance" },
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
	{ label: "Interactive in-app AI chat" },
	{
		label: "Weekly & monthly email progress reports",
		learnSlugs: LEARN_SLUGS.report,
	},
	{ label: "Persistent memory across your sessions" },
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

/** Resolves a feature's learnSlugs for rendering "Learn more" links next to
 * a feature row. `learnSlugs` are hand-picked, known-valid /learn slugs
 * (see `LEARN_SLUGS` above), so this is just a wrapper shape — no article
 * lookup needed since callers only ever link by slug, never render title. */
export function learnLinksFor(feature: PricingFeature): { slug: string }[] {
	return (feature.learnSlugs ?? []).map((slug) => ({ slug }));
}
