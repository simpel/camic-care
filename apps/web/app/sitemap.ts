import type { MetadataRoute } from "next";
import { prisma } from "@repo/db";
import { ARTICLES } from "@/lib/learn";

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
	const [techniques, areas] = await Promise.all([
		prisma.technique.findMany({ select: { slug: true, updatedAt: true } }),
		prisma.area.findMany({ select: { slug: true, updatedAt: true } }),
	]);

	const staticRoutes: MetadataRoute.Sitemap = [
		{ url: appUrl, changeFrequency: "weekly", priority: 1 },
		{ url: `${appUrl}/techniques`, changeFrequency: "weekly", priority: 0.9 },
		{ url: `${appUrl}/learn`, changeFrequency: "monthly", priority: 0.6 },
		{ url: `${appUrl}/privacy`, changeFrequency: "yearly", priority: 0.3 },
		{ url: `${appUrl}/tos`, changeFrequency: "yearly", priority: 0.3 },
	];

	const articleRoutes: MetadataRoute.Sitemap = ARTICLES.map((article) => ({
		url: `${appUrl}/learn/${article.slug}`,
		changeFrequency: "monthly",
		priority: 0.5,
	}));

	const techniqueRoutes: MetadataRoute.Sitemap = techniques.map((technique) => ({
		url: `${appUrl}/techniques/${technique.slug}`,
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
