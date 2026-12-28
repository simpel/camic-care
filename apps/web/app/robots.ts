import type { MetadataRoute } from "next";

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3030";

// Everything below is either an authenticated account surface, an admin
// surface, or a functional/utility page with no indexable content of its
// own — kept in sync with the per-page `robots: { index: false }` metadata
// on each of these routes (see apps/web/AGENTS.md's page inventory).
const DISALLOWED_PATHS = [
	"/account",
	"/admin",
	"/api",
	"/checkout",
	"/claim",
	"/invite",
	"/library/exercises",
	"/sessions",
	"/sign-in",
	"/techniques",
	"/you",
];

const AI_AGENTS = [
	"GPTBot",
	"OAI-SearchBot",
	"ChatGPT-User",
	"ClaudeBot",
	"Claude-User",
	"Claude-SearchBot",
	"Google-Extended",
	"Applebot-Extended",
	"PerplexityBot",
	"Perplexity-User",
];

export default function robots(): MetadataRoute.Robots {
	return {
		rules: [
			{ userAgent: "*", allow: "/", disallow: DISALLOWED_PATHS },
			// AI search and assistants, named so they get the same rules and
			// not a stricter default (a CDN's or a crawler's own).
			{ userAgent: AI_AGENTS, allow: "/", disallow: DISALLOWED_PATHS },
		],
		sitemap: `${appUrl}/sitemap.xml`,
	};
}
