import type { Metadata } from "next";
import { getArticleImage } from "@repo/db/queries";
import { APP_NAME } from "@/lib/app-name";

// Setting a page-level `openGraph`/`twitter` object fully replaces the
// parent's (Next.js doesn't deep-merge those fields down the tree), which
// would silently drop the auto-generated opengraph-image.tsx/twitter-image.tsx
// output that every page would otherwise inherit from the root layout. Every
// override below re-points at the same site-wide wordmark image explicitly
// so a page-specific title/description doesn't cost it the share image.
const OG_IMAGE = { url: "/opengraph-image", width: 1200, height: 630, alt: APP_NAME };
const TWITTER_IMAGE_URL = "/twitter-image";

export type PageOgImage = { url: string; width?: number; height?: number; alt?: string } | null | undefined;

/**
 * Metadata for a public, indexable page: title/description plus matching
 * OpenGraph/Twitter overrides and a canonical URL. Pass `image` (e.g. a
 * /library/articles article's or technique's generated hero image, via
 * `getArticleImage`/`getTechniqueImage`) to share that subject's own
 * picture instead of the site-wide wordmark — falls back to the wordmark
 * when omitted or `null` (nothing generated for that slug yet, a normal,
 * first-class state).
 */
export function publicPageMetadata({
	title,
	description,
	path,
	image,
}: {
	title: string;
	description: string;
	path: string;
	image?: PageOgImage;
}): Metadata {
	const ogImage = image
		? { url: image.url, width: image.width ?? 1200, height: image.height ?? 630, alt: image.alt ?? title }
		: OG_IMAGE;
	const twitterImage = image?.url ?? TWITTER_IMAGE_URL;

	return {
		title,
		description,
		alternates: { canonical: path },
		openGraph: { title, description, url: path, images: [ogImage] },
		twitter: { title, description, card: "summary_large_image", images: [twitterImage] },
	};
}

/** A /learn article's own generated hero image, shaped for
 * `publicPageMetadata`'s `image` param — `null` when nothing's been
 * generated for that slug yet. */
export async function articleOgImage(slug: string, alt: string): Promise<PageOgImage> {
	const row = await getArticleImage(slug);
	return row ? { url: row.url, alt } : null;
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
