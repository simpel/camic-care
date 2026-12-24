import type { MetadataRoute } from "next";
import { prisma } from "@repo/db";
import { getArticles } from "@repo/db/queries";

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3030";

// Otherwise prerendered, which would need a database at image build time.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
	const [articles, techniques, areas] = await Promise.all([
		getArticles(),
		prisma.technique.findMany({ select: { slug: true, updatedAt: true } }),
		prisma.area.findMany({ select: { slug: true, updatedAt: true } }),
	]);

	const staticRoutes: MetadataRoute.Sitemap = [
		{ url: appUrl, changeFrequency: "weekly", priority: 1 },
		{ url: `${appUrl}/library`, changeFrequency: "weekly", priority: 0.8 },
		{ url: `${appUrl}/library/techniques`, changeFrequency: "weekly", priority: 0.9 },
		{ url: `${appUrl}/library/articles`, changeFrequency: "monthly", priority: 0.6 },
		{ url: `${appUrl}/privacy`, changeFrequency: "yearly", priority: 0.3 },
		{ url: `${appUrl}/tos`, changeFrequency: "yearly", priority: 0.3 },
	];

	const articleRoutes: MetadataRoute.Sitemap = articles.map((article) => ({
		url: `${appUrl}/library/articles/${article.slug}`,
		lastModified: article.updatedAt,
		changeFrequency: "monthly",
		priority: 0.5,
	}));

	const techniqueRoutes: MetadataRoute.Sitemap = techniques.map((technique) => ({
		url: `${appUrl}/library/techniques/${technique.slug}`,
		lastModified: technique.updatedAt,
		changeFrequency: "monthly",
		priority: 0.7,
	}));

	const areaRoutes: MetadataRoute.Sitemap = areas.map((area) => ({
		url: `${appUrl}/areas/${area.slug}`,
		lastModified: area.updatedAt,
		changeFrequency: "monthly",
		priority: 0.8,
	}));

	return [...staticRoutes, ...articleRoutes, ...areaRoutes, ...techniqueRoutes];
}
