import { prisma } from "@repo/db";
import { getArticles } from "@repo/db/queries";
import { APP_NAME } from "@/lib/app-name";

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3030";

// Built from the same rows as the sitemap, so it never links a page that has
// moved or gone. Otherwise prerendered, which would need a database at image
// build time.
export const dynamic = "force-dynamic";

const link = (title: string, path: string, about?: string) =>
	`- [${title}](${appUrl}${path})${about ? `: ${about.replace(/\s+/g, " ").trim()}` : ""}`;

export async function GET() {
	const [articles, areas, techniques] = await Promise.all([
		getArticles(),
		prisma.area.findMany({
			select: { name: true, slug: true, description: true },
			orderBy: { name: "asc" },
		}),
		prisma.technique.findMany({
			select: { name: true, slug: true, description: true },
			orderBy: { name: "asc" },
		}),
	]);

	const body = [
		`# ${APP_NAME}`,
		"",
		"> A guide through evidence-based therapeutic techniques — CBT, ACT, DBT and beyond — with AI woven through follow-up, personalized insights, and progress reports, not just a chat feature bolted on top. Also supports connecting external MCP clients.",
		"",
		`${APP_NAME} is not a crisis service and does not replace a licensed therapist. It is a structured way to practice evidence-based techniques in conversation, with optional analysis of your own patterns over time.`,
		"",
		"## Product",
		"",
		link(
			"Home",
			"",
			"overview of the platform, guided techniques with AI-driven follow-up",
		),
		link("Library", "/library", "every technique and article"),
		link(
			"Techniques",
			"/library/techniques",
			"the full library of therapeutic techniques",
		),
		link(
			"Articles",
			"/library/articles",
			"guides, and how each dashboard insight is computed",
		),
		"",
		"## Areas",
		"",
		...areas.map((a) => link(a.name, `/areas/${a.slug}`, a.description)),
		"",
		"## Articles",
		"",
		...articles.map((a) =>
			link(a.title, `/library/articles/${a.slug}`, a.tagline),
		),
		"",
		"## Techniques",
		"",
		...techniques.map((t) =>
			link(t.name, `/library/techniques/${t.slug}`, t.description),
		),
		"",
		"## Policies",
		"",
		link(
			"Privacy",
			"/privacy",
			`what ${APP_NAME} collects, why, who it's shared with, and how to get it deleted`,
		),
		link("Terms of Service", "/tos"),
		"",
	].join("\n");

	return new Response(body, {
		headers: { "Content-Type": "text/plain; charset=utf-8" },
	});
}
