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
