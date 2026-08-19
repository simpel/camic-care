/**
 * Maps the insight kinds surfaced elsewhere in the app (dashboard cards,
 * emailed progress reports) to the /library/articles article(s) that explain
 * them. Kept separate from the article content itself so callers (e.g. the
 * email templates) can link "how is this computed?" without importing MDX.
 */
export type InsightKind = "themes" | "effectiveness" | "patterns" | "report";

export const ARTICLE_SLUGS: Record<InsightKind, string[]> = {
	themes: ["themes-and-topics", "emotional-trajectory"],
	effectiveness: ["technique-effectiveness"],
	patterns: ["mood-patterns", "triggers-and-goals"],
	report: ["progress-reports"],
};

/**
 * Category of a /library/articles article. The two axes it now serves:
 *  - "Guide"   — problem-first, top-of-funnel content ("panic attacks",
 *                "racing thoughts"). Written for a cold visitor searching a
 *                problem, each links down into the technique catalog. This is
 *                the SEO/social surface.
 *  - "Insight" — how a dashboard insight is computed (the transparency docs).
 *  - "Report"  — the emailed narrative summary.
 *
 * Article content itself is DB-backed (`Article` model, `@repo/db/queries`'s
 * `getArticles`/`getArticleBySlug`) rather than a static array here — see
 * `packages/db/prisma/seed/articles.ts`. This module keeps only what isn't
 * DB content: the category enum (validated in app code, not a DB enum, same
 * convention as `ArticleImage.viewport`/`mode`) and `articleUrl`.
 */
export const ARTICLE_CATEGORY_VALUES = ["Guide", "Insight", "Report"] as const;
export type ArticleCategory = (typeof ARTICLE_CATEGORY_VALUES)[number];

/**
 * Builds a URL to a /library/articles article. Relative by default (safe
 * inside client-rendered pages); pass `absolute: true` for contexts that
 * need a fully-qualified URL, such as an email, which resolves against
 * NEXT_PUBLIC_APP_URL (falling back to localhost for local dev).
 */
export function articleUrl(slug: string, opts?: { absolute?: boolean }): string {
	const path = `/library/articles/${slug}`;
	if (!opts?.absolute) return path;

	const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3030";
	return `${base.replace(/\/$/, "")}${path}`;
}
