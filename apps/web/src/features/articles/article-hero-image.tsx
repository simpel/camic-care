import { getArticleImage } from "@repo/db/queries";
import { ArticleThumbnail } from "./article-thumbnail";

/**
 * Centered, full-row hero image for a /learn article's detail page,
 * placed just after the introduction — distinct from ArticleThumbnail's
 * card treatment on the /learn index. Renders nothing when no image has
 * been generated yet for this slug, same first-class-absence convention
 * as ArticleThumbnail itself.
 */
export async function ArticleHeroImage({ slug, title }: { slug: string; title: string }) {
	const image = await getArticleImage(slug);
	if (!image) return null;

	return (
		<div className="not-prose mx-auto w-full max-w-2xl">
			<ArticleThumbnail title={title} image={image} />
		</div>
	);
}
