import type { Metadata } from "next";
import { APP_NAME } from "@/lib/app-name";

// Setting a page-level `openGraph`/`twitter` object fully replaces the
// parent's (Next.js doesn't deep-merge those fields down the tree), which
// would silently drop the auto-generated opengraph-image.tsx/twitter-image.tsx
// output that every page would otherwise inherit from the root layout. Every
// override below re-points at the same site-wide wordmark image explicitly
// so a page-specific title/description doesn't cost it the share image.
const OG_IMAGE = { url: "/opengraph-image", width: 1200, height: 630, alt: APP_NAME };
const TWITTER_IMAGE_URL = "/twitter-image";

/**
 * Metadata for a public, indexable page: title/description plus matching
 * OpenGraph/Twitter overrides and a canonical URL.
 */
export function publicPageMetadata({
	title,
	description,
	path,
}: {
	title: string;
	description: string;
	path: string;
}): Metadata {
	return {
		title,
		description,
		alternates: { canonical: path },
		openGraph: { title, description, url: path, images: [OG_IMAGE] },
		twitter: { title, description, card: "summary_large_image", images: [TWITTER_IMAGE_URL] },
	};
}

/**
 * Metadata for an authenticated, admin, or purely functional page that
 * should never be indexed or surfaced in search/AI-search results.
 */
export function privatePageMetadata({
	title,
	description,
}: {
	title: string;
	description?: string;
}): Metadata {
	return {
		title,
		...(description ? { description } : {}),
		robots: { index: false, follow: false },
	};
}
