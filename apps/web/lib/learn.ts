/**
 * Maps the insight kinds surfaced elsewhere in the app (dashboard cards,
 * emailed progress reports) to the /learn article(s) that explain them.
 * Kept separate from the article content itself so callers (e.g. the email
 * templates) can link "how is this computed?" without importing MDX.
 */
export type InsightKind = "themes" | "effectiveness" | "patterns" | "report";

export const LEARN_SLUGS: Record<InsightKind, string[]> = {
	themes: ["themes-and-topics", "emotional-trajectory"],
	effectiveness: ["technique-effectiveness"],
	patterns: ["mood-patterns", "triggers-and-goals"],
	report: ["progress-reports"],
};

/**
 * Category of a /learn article. The two axes /learn now serves:
 *  - "Guide"   — problem-first, top-of-funnel content ("panic attacks",
 *                "racing thoughts"). Written for a cold visitor searching a
 *                problem, each links down into the technique catalog. This is
 *                the SEO/social surface.
 *  - "Insight" — how a dashboard insight is computed (the transparency docs).
 *  - "Report"  — the emailed narrative summary.
 */
export type ArticleCategory = "Guide" | "Insight" | "Report";

export interface Article {
	slug: string;
	category: ArticleCategory;
	title: string;
	/** One-line hook shown first on the card — the reason to click. */
	hook: string;
	/** Short description used as the card tagline and index blurb. */
	tagline: string;
	/** Rough read time in minutes, shown on the card. */
	readMinutes: number;
}

/**
 * Every /learn Guide, in presentation order. Guides are the traffic play:
 * each is keyed to something a person actually searches for and links into
 * the seeded technique catalog via its end-of-article CTA.
 */
export const GUIDES: Article[] = [
	{
		slug: "panic-attacks",
		category: "Guide",
		title: "How to stop a panic attack",
		hook: "The attack peaks and passes — here's what to do while it does.",
		tagline:
			"What a panic attack actually is, why it feels like danger when you're safe, and three grounding techniques you can start using in the next minute.",
		readMinutes: 6,
	},
	{
		slug: "racing-thoughts",
		category: "Guide",
		title: "Quieting racing, spiraling thoughts",
		hook: "You can't out-think a spiral — but you can step out of it.",
		tagline:
			"Why the mind loops, the difference between fighting a thought and unhooking from it, and the techniques that do each.",
		readMinutes: 7,
	},
	{
		slug: "low-motivation",
		category: "Guide",
		title: "When you can't get moving",
		hook: "Waiting to feel like it is the trap. Action comes first.",
		tagline:
			"Low mood, flat motivation, and the avoidance loop that keeps both going — plus the behavioral approach that works backwards from it.",
		readMinutes: 6,
	},
	{
		slug: "riding-out-urges",
		category: "Guide",
		title: "Riding out an urge without acting on it",
		hook: "An urge is a wave, not a command. Waves crest and fall.",
		tagline:
			"Anger, cravings, the impulse to lash out or shut down — how to put a beat between the feeling and the action, and the skills that build that beat.",
		readMinutes: 6,
	},
	{
		slug: "self-criticism",
		category: "Guide",
		title: "Turning down a harsh inner critic",
		hook: "The voice that says you're not enough isn't telling the truth.",
		tagline:
			"Where the critical voice comes from, why arguing with it rarely works, and the self-compassion and reframing techniques that soften it.",
		readMinutes: 7,
	},
];

/**
 * The transparency articles — how each dashboard insight and the emailed
 * report are computed. Kept in the order the insights appear in the product.
 */
export const INSIGHT_ARTICLES: Article[] = [
	{
		slug: "themes-and-topics",
		category: "Insight",
		title: "Themes & topics",
		hook: "The thread you keep circling, surfaced back to you.",
		tagline:
			"How recurring themes get pulled out of your saved session summaries, and why the same thread showing up again and again is worth noticing.",
		readMinutes: 4,
	},
	{
		slug: "emotional-trajectory",
		category: "Insight",
		title: "Emotional trajectory",
		hook: "A string of check-ins is a line, not a snapshot.",
		tagline:
			"Tone-over-time, read alongside your 1–5 mood check-ins, to show whether things are trending up, down, or holding steady.",
		readMinutes: 4,
	},
	{
		slug: "technique-effectiveness",
		category: "Insight",
		title: "Technique effectiveness",
		hook: "Which techniques actually line up with a better mood for you.",
		tagline:
			"Which techniques tend to line up with a better mood in the 48 hours after — and an honest look at how much data that actually takes.",
		readMinutes: 4,
	},
	{
		slug: "mood-patterns",
		category: "Insight",
		title: "Mood patterns",
		hook: "The Sunday-evening dip you never quite saw.",
		tagline:
			"Weekday and time-of-day patterns in your check-ins, plus a gentle heads-up if your mood looks like it's been sliding.",
		readMinutes: 4,
	},
	{
		slug: "triggers-and-goals",
		category: "Insight",
		title: "Triggers & goals",
		hook: "The things you name in passing, kept on hand.",
		tagline:
			"The situations that keep coming up, and the goals you've stated in your own words — surfaced back to you over time.",
		readMinutes: 4,
	},
	{
		slug: "progress-reports",
		category: "Report",
		title: "Progress reports",
		hook: "A few weeks, narrated — delivered to your inbox.",
		tagline:
			"The emailed narrative summary that ties everything together — what's in it, how often it arrives, and how to turn it off.",
		readMinutes: 4,
	},
];

/**
 * Canonical metadata for every /learn article. Guides first (the entry
 * point for new visitors), then the transparency articles. Keep this in sync
 * with the `slug` used by each `app/learn/<slug>/page.mdx` and with
 * `LEARN_SLUGS` above.
 */
export const ARTICLES: Article[] = [...GUIDES, ...INSIGHT_ARTICLES];

/** Every article slug — used by the sitemap and static-param generation. */
export const ARTICLE_SLUGS = ARTICLES.map((a) => a.slug);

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
