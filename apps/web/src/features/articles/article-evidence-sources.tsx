import { getArticleBySlug } from "@repo/db/queries";
import { TechniqueEvidenceBadge } from "@/src/features/techniques/components/technique-evidence-badge";

export async function ArticleEvidenceSources({ slug }: { slug: string }) {
	const article = await getArticleBySlug(slug);
	if (!article || !article.evidenceSources || article.evidenceSources.length === 0) {
		return null;
	}

	return <TechniqueEvidenceBadge sources={article.evidenceSources} />;
}
