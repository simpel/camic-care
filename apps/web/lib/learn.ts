/**
 * Maps the insight kinds surfaced elsewhere in the app (dashboard cards,
 * emailed progress reports) to the /learn article(s) that explain them.
 * Kept separate from the article content itself so callers (e.g. the email
 * templates in a future work package) can link "how is this computed?"
 * without importing MDX.
 */
export type InsightKind = "themes" | "effectiveness" | "patterns" | "report";

export const LEARN_SLUGS: Record<InsightKind, string[]> = {
	themes: ["themes-and-topics", "emotional-trajectory"],
	effectiveness: ["technique-effectiveness"],
	patterns: ["mood-patterns", "triggers-and-goals"],
	report: ["progress-reports"],
};

/** Category label shown on an article's card/listing — mirrors how the
 * article is framed in its own metadata (an "Insight" the dashboard
 * surfaces, or the emailed "Report"). */
export type ArticleCategory = "Insight" | "Report";

export interface Article {
	slug: string;
	category: ArticleCategory;
	title: string;
	/** Short one/two-sentence description used as both the card tagline and
	 * the /learn index blurb. */
	tagline: string;
}

/**
 * Canonical metadata for every /learn article, in the order they should be
 * presented (index page, homepage teaser grid, etc). Keep this in sync with
 * the `slug` used by each `app/learn/<slug>/page.mdx` and with `LEARN_SLUGS`
 * above.
 */
export const ARTICLES: Article[] = [
	{
		slug: "themes-and-topics",
		category: "Insight",
		title: "Themes & topics",
		tagline:
			"How recurring themes get pulled out of your saved session summaries, and why the same thread showing up again and again is worth noticing.",
	},
	{
		slug: "emotional-trajectory",
		category: "Insight",
		title: "Emotional trajectory",
		tagline:
			"Tone-over-time, read alongside your 1–5 mood check-ins, to show whether things are trending up, down, or holding steady.",
	},
	{
		slug: "technique-effectiveness",
		category: "Insight",
		title: "Technique effectiveness",
		tagline:
			"Which techniques tend to line up with a better mood in the 48 hours after — and an honest look at how much data that actually takes.",
	},
	{
		slug: "mood-patterns",
		category: "Insight",
		title: "Mood patterns",
		tagline:
			"Weekday and time-of-day patterns in your check-ins, plus a gentle heads-up if your mood looks like it's been sliding.",
	},
	{
		slug: "triggers-and-goals",
		category: "Insight",
		title: "Triggers & goals",
		tagline:
			"The situations that keep coming up, and the goals you've stated in your own words — surfaced back to you over time.",
	},
	{
		slug: "progress-reports",
		category: "Report",
		title: "Progress reports",
		tagline:
			"The emailed narrative summary that ties everything together — what's in it, how often it arrives, and how to turn it off.",
	},
];

/**
 * Builds a URL to a /learn article. Relative by default (safe inside
 * client-rendered pages); pass `absolute: true` for contexts that need a
 * fully-qualified URL, such as an email, which resolves against
 * NEXT_PUBLIC_APP_URL (falling back to localhost for local dev).
 */
export function learnUrl(slug: string, opts?: { absolute?: boolean }): string {
	const path = `/learn/${slug}`;
	if (!opts?.absolute) return path;

	const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
	return `${base.replace(/\/$/, "")}${path}`;
}
