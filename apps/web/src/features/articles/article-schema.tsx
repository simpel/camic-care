import { getArticleBySlug, getArticleImage } from "@repo/db/queries";
import { APP_NAME } from "@/lib/app-name";

/**
 * Per-article schema.org JSON-LD, emitted inside a /learn article body.
 * Pulls title/description/category from the canonical `Article` DB row by
 * slug so the structured data can't drift from the card metadata. Guides get
 * `Article` (top-of-funnel editorial content search/answer engines index and
 * cite); the transparency docs get `TechArticle`.
 *
 * The content is first-party, but `<` is still escaped so a stray sequence
 * in a title can't break out of the <script> tag.
 */
export async function ArticleSchema({ slug }: { slug: string }) {
	const [article, ogImage] = await Promise.all([getArticleBySlug(slug), getArticleImage(slug)]);
	if (!article) return null;

	const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3030";
	const url = `${base}/learn/${article.slug}`;

	const jsonLd = {
		"@context": "https://schema.org",
		"@type": article.category === "Guide" ? "Article" : "TechArticle",
		headline: article.title,
		description: article.tagline,
		url,
		...(ogImage ? { image: new URL(ogImage.url, base).href } : {}),
		mainEntityOfPage: { "@type": "WebPage", "@id": url },
		isPartOf: { "@type": "WebSite", name: APP_NAME, url: base },
		publisher: { "@type": "Organization", name: APP_NAME, url: base },
		inLanguage: "en",
	};

	return (
		<script
			type="application/ld+json"
			dangerouslySetInnerHTML={{
				__html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
			}}
		/>
	);
}
